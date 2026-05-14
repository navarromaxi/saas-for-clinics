"use client"

import { useEffect, useMemo, useState } from "react"
import { CheckCircle2, Plus, ReceiptText, Save, Trash2 } from "lucide-react"
import { toast } from "sonner"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { getDentalScopeLabel, planRequiresTooth } from "@/lib/dental-plan-catalog"
import {
  buildDentalPaymentDescription,
  getEffectiveDentalTreatmentStatus,
  getLinkedPaymentForDentalTreatment,
  getLinkedPaymentsForDentalTreatment,
} from "@/lib/dental-treatment-payments"
import { createDentalTreatmentFromPlan, DENTAL_TREATMENT_STATUS_OPTIONS, getDentalTreatmentBudgetTotal, getDentalTreatmentStatusMeta, normalizeDentalTreatments } from "@/lib/dental-treatments"
import { useClinic } from "@/lib/store"
import type { BillingPlan, DentalTreatmentStatus, Payment, Patient } from "@/lib/types"

interface DentalTreatmentPlannerProps {
  patient: Patient
}

type DraftTreatment = {
  planId?: string
  planName: string
  tooth: string
  status: DentalTreatmentStatus
  amount: string
  notes: string
}

const emptyDraft: DraftTreatment = {
  planId: undefined,
  planName: "",
  tooth: "",
  status: "propuesto",
  amount: "",
  notes: "",
}

export function DentalTreatmentPlanner({ patient }: DentalTreatmentPlannerProps) {
  const { billingPlans, updatePatient, addPayment, payments, branches } = useClinic()
  const [treatments, setTreatments] = useState(() => normalizeDentalTreatments(patient.dentalTreatments))
  const [draft, setDraft] = useState<DraftTreatment>(emptyDraft)

  useEffect(() => {
    setTreatments(normalizeDentalTreatments(patient.dentalTreatments))
  }, [patient.dentalTreatments, patient.id])

  const activeBranchId = useMemo(() => branches.find((branch) => branch.isActive)?.id, [branches])
  const treatmentCatalog = useMemo(
    () => billingPlans.filter((plan) => plan.isActive).sort((a, b) => a.name.localeCompare(b.name)),
    [billingPlans],
  )
  const selectedPlan = useMemo(
    () => treatmentCatalog.find((plan) => plan.id === draft.planId),
    [draft.planId, treatmentCatalog],
  )
  const totalBudget = useMemo(() => getDentalTreatmentBudgetTotal(treatments), [treatments])
  const originalSerialized = useMemo(() => JSON.stringify(normalizeDentalTreatments(patient.dentalTreatments)), [patient.dentalTreatments])
  const currentSerialized = useMemo(() => JSON.stringify(treatments), [treatments])
  const isDirty = originalSerialized !== currentSerialized

  const statusCounts = DENTAL_TREATMENT_STATUS_OPTIONS
    .map((option) => ({
      ...option,
      total: treatments.filter((record) => record.status === option.value).length,
    }))
    .filter((option) => option.total > 0)

  const resetDraft = () => setDraft(emptyDraft)

  const handleSelectPlan = (planId: string) => {
    const plan = treatmentCatalog.find((item) => item.id === planId)
    const base = createDentalTreatmentFromPlan(plan)
    setDraft({
      planId: base.planId,
      planName: base.planName,
      tooth: "",
      status: base.status,
      amount: String(base.amount || ""),
      notes: base.notes || "",
    })
  }

  const handleAddTreatment = () => {
    const name = draft.planName.trim()
    const amount = Number(draft.amount)
    const tooth = draft.tooth.trim()

    if (!name) {
      toast.error("Selecciona o ingresa un tratamiento")
      return
    }

    if (!Number.isFinite(amount) || amount <= 0) {
      toast.error("Ingresa un monto valido")
      return
    }

    if (planRequiresTooth(selectedPlan) && !tooth) {
      toast.error("Este tratamiento requiere indicar la pieza dental")
      return
    }

    setTreatments((prev) => [
      {
        id: `dt-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        planId: draft.planId,
        planName: name,
        tooth: tooth || undefined,
        status: draft.status,
        amount,
        notes: draft.notes.trim() || undefined,
        createdAt: new Date().toISOString().slice(0, 10),
      },
      ...prev,
    ])

    resetDraft()
  }

  const handleDeleteTreatment = (id: string) => {
    setTreatments((prev) => prev.filter((item) => item.id !== id))
  }

  const handleSave = () => {
    const normalized = normalizeDentalTreatments(treatments)
    updatePatient(patient.id, {
      clinicId: patient.clinicId,
      dentalTreatments: normalized,
    })
    toast.success("Plan de tratamientos actualizado")
  }

  const handleCreatePayment = (treatmentId: string) => {
    const treatment = treatments.find((item) => item.id === treatmentId)
    if (!treatment) return

      if (getLinkedPaymentsForDentalTreatment(payments, treatmentId).length > 0) {
        toast.message("Este tratamiento ya tiene un cobro asociado")
        return
      }

    if (!activeBranchId) {
      toast.error("Necesitas al menos una sucursal activa para registrar cobros")
      return
    }

    const patientName = `${patient.firstName} ${patient.lastName}`.trim()
    addPayment({
      patientId: patient.id,
      branchId: activeBranchId,
      paymentKind: "individual",
      amount: treatment.amount,
      method: "efectivo",
      status: treatment.status === "realizado" ? "pagado" : "pendiente",
      date: new Date().toISOString().slice(0, 10),
      description: buildDentalPaymentDescription([treatment], patientName),
      dentalTreatmentIds: [treatment.id],
      attachments: [],
    })

    toast.success("Cobro generado en Pagos")
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Plan de tratamientos y presupuesto</CardTitle>
        <CardDescription>
          Arma tratamientos por pieza usando el catalogo dental y genera cobros reales desde la misma ficha del paciente.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        <div className="grid gap-4 md:grid-cols-3">
          <div className="rounded-xl border bg-muted/20 p-4">
            <p className="text-sm text-muted-foreground">Tratamientos cargados</p>
            <p className="mt-1 text-2xl font-bold">{treatments.length}</p>
          </div>
          <div className="rounded-xl border bg-muted/20 p-4">
            <p className="text-sm text-muted-foreground">Presupuesto activo</p>
            <p className="mt-1 text-2xl font-bold">${totalBudget.toLocaleString("es-AR")}</p>
          </div>
          <div className="rounded-xl border bg-muted/20 p-4">
            <p className="text-sm text-muted-foreground">Cobros generados</p>
            <p className="mt-1 text-2xl font-bold text-emerald-600">
              {treatments.filter((item) => getLinkedPaymentsForDentalTreatment(payments, item.id).length > 0).length}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {statusCounts.length === 0 ? (
            <Badge variant="outline">Sin tratamientos cargados</Badge>
          ) : (
            statusCounts.map((item) => (
              <Badge key={item.value} variant="outline" className={item.badgeClassName}>
                {item.label}: {item.total}
              </Badge>
            ))
          )}
        </div>

        <div className="rounded-xl border p-4">
          <div className="grid gap-4 lg:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Tratamiento base</Label>
              <Select value={draft.planId ?? ""} onValueChange={handleSelectPlan}>
                <SelectTrigger>
                  <SelectValue placeholder="Seleccionar del catalogo dental" />
                </SelectTrigger>
                <SelectContent>
                  {treatmentCatalog.map((plan) => (
                    <SelectItem key={plan.id} value={plan.id}>
                      {plan.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {selectedPlan ? (
                <div className="flex flex-wrap gap-2 pt-1">
                  {selectedPlan.dentalCategory ? <Badge variant="outline">{selectedPlan.dentalCategory}</Badge> : null}
                  <Badge variant="outline">{getDentalScopeLabel(selectedPlan.dentalScope)}</Badge>
                  {planRequiresTooth(selectedPlan) ? <Badge variant="secondary">Requiere pieza</Badge> : null}
                </div>
              ) : null}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="treatmentName">Nombre del tratamiento</Label>
              <Input
                id="treatmentName"
                value={draft.planName}
                onChange={(event) => setDraft((prev) => ({ ...prev, planName: event.target.value }))}
                placeholder="Ej: Restauracion resina"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="tooth">Pieza dental</Label>
              <Input
                id="tooth"
                value={draft.tooth}
                onChange={(event) => setDraft((prev) => ({ ...prev, tooth: event.target.value }))}
                placeholder={planRequiresTooth(selectedPlan) ? "Ej: 16" : "Opcional"}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Estado</Label>
              <Select
                value={draft.status}
                onValueChange={(value) => setDraft((prev) => ({ ...prev, status: value as DentalTreatmentStatus }))}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Seleccionar estado" />
                </SelectTrigger>
                <SelectContent>
                  {DENTAL_TREATMENT_STATUS_OPTIONS.map((option) => (
                    <SelectItem key={option.value} value={option.value}>
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="amount">Monto</Label>
              <Input
                id="amount"
                type="number"
                min="0"
                step="0.01"
                value={draft.amount}
                onChange={(event) => setDraft((prev) => ({ ...prev, amount: event.target.value }))}
                placeholder="0"
              />
            </div>
            <div className="space-y-1.5 lg:col-span-2">
              <Label htmlFor="notes">Notas</Label>
              <Textarea
                id="notes"
                value={draft.notes}
                onChange={(event) => setDraft((prev) => ({ ...prev, notes: event.target.value }))}
                placeholder="Aclaraciones del tratamiento, materiales, prioridad clinica, etc."
                rows={3}
              />
            </div>
          </div>

          <div className="mt-4 flex flex-wrap gap-2">
            <Button type="button" variant="outline" onClick={handleAddTreatment}>
              <Plus className="mr-2 h-4 w-4" />
              Agregar al presupuesto
            </Button>
            <Button type="button" onClick={handleSave} disabled={!isDirty}>
              <Save className="mr-2 h-4 w-4" />
              Guardar plan
            </Button>
          </div>
        </div>

        <div className="space-y-3">
          {treatments.length === 0 ? (
            <div className="rounded-xl border border-dashed p-6 text-sm text-muted-foreground">
              Todavia no hay tratamientos propuestos para este paciente.
            </div>
          ) : (
            treatments.map((treatment) => {
              const linkedPayments = getLinkedPaymentsForDentalTreatment(payments, treatment.id)
              const linkedPayment = getLinkedPaymentForDentalTreatment(payments, treatment.id)
              const effectiveStatus = getEffectiveDentalTreatmentStatus(treatment, linkedPayments)
              const statusMeta = getDentalTreatmentStatusMeta(effectiveStatus)
              const linkedPlan = treatmentCatalog.find((plan) => plan.id === treatment.planId)
              return (
                <div key={treatment.id} className="rounded-xl border p-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-semibold">{treatment.planName}</p>
                        {treatment.tooth ? <Badge variant="outline">Pieza {treatment.tooth}</Badge> : null}
                        {linkedPlan?.dentalCategory ? <Badge variant="outline">{linkedPlan.dentalCategory}</Badge> : null}
                        <Badge variant="outline" className={statusMeta?.badgeClassName}>
                          {statusMeta?.label ?? effectiveStatus}
                        </Badge>
                        {linkedPayments.length > 0 ? (
                          <Badge variant={linkedPayments.some((payment) => payment.status === "pagado") ? "secondary" : "outline"}>
                            {linkedPayments.length > 1 ? `Cobros ${linkedPayments.length}` : `Cobro ${linkedPayment?.status ?? "generado"}`}
                          </Badge>
                        ) : null}
                      </div>
                      <div className="mt-1 flex flex-wrap gap-3 text-xs text-muted-foreground">
                        <span>Alta: {treatment.createdAt}</span>
                        <span>Monto: ${treatment.amount.toLocaleString("es-AR")}</span>
                        <span>Aplicacion: {getDentalScopeLabel(linkedPlan?.dentalScope)}</span>
                      </div>
                      {treatment.notes ? <p className="mt-2 text-sm text-muted-foreground whitespace-pre-line">{treatment.notes}</p> : null}
                    </div>
                    <div className="flex flex-wrap justify-end gap-2">
                      {linkedPayment ? (
                        <Button type="button" variant="outline" size="sm" disabled>
                          <CheckCircle2 className="mr-2 h-4 w-4" />
                          Cobro generado
                        </Button>
                      ) : (
                        <Button type="button" variant="outline" size="sm" onClick={() => handleCreatePayment(treatment.id)}>
                          <ReceiptText className="mr-2 h-4 w-4" />
                          Generar cobro
                        </Button>
                      )}
                      <Button type="button" variant="ghost" size="icon" className="text-destructive" onClick={() => handleDeleteTreatment(treatment.id)}>
                        <Trash2 className="h-4 w-4" />
                        <span className="sr-only">Eliminar tratamiento</span>
                      </Button>
                    </div>
                  </div>
                </div>
              )
            })
          )}
        </div>
      </CardContent>
    </Card>
  )
}
