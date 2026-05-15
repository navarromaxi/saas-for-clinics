"use client"

import { useEffect, useMemo, useState } from "react"
import { format } from "date-fns"
import { es } from "date-fns/locale"
import { jsPDF } from "jspdf"
import { CheckCircle2, FileDown, Plus, ReceiptText, Save, Trash2 } from "lucide-react"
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
  const { clinic, billingPlans, updatePatient, addPayment, payments, branches } = useClinic()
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

  const loadImageDataUrl = async (src: string) => {
    const response = await fetch(src)
    if (!response.ok) {
      throw new Error("No se pudo descargar el logo")
    }

    const blob = await response.blob()

    return await new Promise<string>((resolve, reject) => {
      const reader = new FileReader()
      reader.onloadend = () => {
        if (typeof reader.result === "string") {
          resolve(reader.result)
          return
        }
        reject(new Error("No se pudo leer el logo"))
      }
      reader.onerror = () => reject(new Error("No se pudo leer el logo"))
      reader.readAsDataURL(blob)
    })
  }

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

  const handleExportProposal = async () => {
    const proposalTreatments = treatments.filter((item) => item.status !== "cancelado")

    if (proposalTreatments.length === 0) {
      toast.error("Agrega al menos un tratamiento activo para emitir la propuesta")
      return
    }

    const patientName = `${patient.firstName} ${patient.lastName}`.trim()
    const patientAge = (() => {
      const birthDate = new Date(`${patient.dateOfBirth}T12:00:00`)
      if (Number.isNaN(birthDate.getTime())) return undefined
      const diffMs = Date.now() - birthDate.getTime()
      return Math.max(0, Math.floor(diffMs / (365.25 * 24 * 60 * 60 * 1000)))
    })()
    const totalAmount = proposalTreatments.reduce((sum, item) => sum + item.amount, 0)
    const acceptedCount = proposalTreatments.filter((item) => item.status === "aceptado" || item.status === "en_proceso" || item.status === "realizado").length
    const proposalDate = format(new Date(), "dd MMM yyyy", { locale: es })
    const proposalCode = `PROP-${format(new Date(), "yyyyMMdd-HHmm")}`
    const pdf = new jsPDF({
      orientation: "portrait",
      unit: "mm",
      format: "a4",
    })

    const drawWrappedText = (text: string, x: number, y: number, width: number, lineHeight = 5) => {
      const lines = pdf.splitTextToSize(text, width)
      pdf.text(lines, x, y)
      return y + lines.length * lineHeight
    }

    const drawSummaryCard = (x: number, title: string, value: string, tone: "teal" | "slate" | "sky") => {
      const tones = {
        teal: { fill: [240, 253, 250] as const, text: [15, 118, 110] as const },
        slate: { fill: [248, 250, 252] as const, text: [51, 65, 85] as const },
        sky: { fill: [240, 249, 255] as const, text: [3, 105, 161] as const },
      } as const
      const palette = tones[tone]
      pdf.setFillColor(palette.fill[0], palette.fill[1], palette.fill[2])
      pdf.roundedRect(x, 66, 54, 18, 4, 4, "F")
      pdf.setFont("helvetica", "bold")
      pdf.setFontSize(9)
      pdf.setTextColor(100, 116, 139)
      pdf.text(title, x + 4, 73)
      pdf.setFontSize(15)
      pdf.setTextColor(palette.text[0], palette.text[1], palette.text[2])
      pdf.text(value, x + 4, 80)
    }

    pdf.setFillColor(248, 250, 252)
    pdf.rect(0, 0, 210, 297, "F")
    pdf.setFillColor(15, 118, 110)
    pdf.roundedRect(12, 12, 186, 36, 8, 8, "F")

    if (clinic.logo) {
      try {
        const imageDataUrl = await loadImageDataUrl(clinic.logo)
        pdf.addImage(imageDataUrl, "PNG", 18, 18, 18, 18)
      } catch {
        pdf.setFillColor(255, 255, 255)
        pdf.roundedRect(18, 18, 18, 18, 4, 4, "F")
        pdf.setFont("helvetica", "bold")
        pdf.setFontSize(14)
        pdf.setTextColor(15, 118, 110)
        pdf.text((clinic.name || "C").slice(0, 1).toUpperCase(), 27, 30.5, { align: "center" })
      }
    } else {
      pdf.setFillColor(255, 255, 255)
      pdf.roundedRect(18, 18, 18, 18, 4, 4, "F")
      pdf.setFont("helvetica", "bold")
      pdf.setFontSize(14)
      pdf.setTextColor(15, 118, 110)
      pdf.text((clinic.name || "C").slice(0, 1).toUpperCase(), 27, 30.5, { align: "center" })
    }

    pdf.setFont("helvetica", "bold")
    pdf.setFontSize(20)
    pdf.setTextColor(255, 255, 255)
    pdf.text("Propuesta de tratamiento", 42, 26)
    pdf.setFont("helvetica", "normal")
    pdf.setFontSize(10)
    pdf.text(clinic.name || "Clinica dental", 42, 33)
    pdf.text(proposalCode, 42, 39)

    pdf.setTextColor(226, 232, 240)
    pdf.text(proposalDate, 190, 24, { align: "right" })
    pdf.text(clinic.phone || "Telefono no registrado", 190, 31, { align: "right" })
    pdf.text(clinic.email || "Email no registrado", 190, 38, { align: "right" })

    pdf.setDrawColor(226, 232, 240)
    pdf.setFillColor(255, 255, 255)
    pdf.roundedRect(12, 54, 186, 34, 6, 6, "FD")
    pdf.setFont("helvetica", "bold")
    pdf.setFontSize(10)
    pdf.setTextColor(100, 116, 139)
    pdf.text("Paciente", 18, 63)
    pdf.text("Documento", 88, 63)
    pdf.text("Telefono", 138, 63)
    pdf.setFont("helvetica", "normal")
    pdf.setFontSize(12)
    pdf.setTextColor(15, 23, 42)
    pdf.text(patientName || "Paciente sin nombre", 18, 70)
    pdf.text(patient.cedula || "No registrado", 88, 70)
    pdf.text(patient.phone || "No registrado", 138, 70)
    pdf.setFont("helvetica", "bold")
    pdf.setFontSize(10)
    pdf.setTextColor(100, 116, 139)
    pdf.text("Edad", 18, 80)
    pdf.text("Email", 48, 80)
    pdf.text("Motivo", 138, 80)
    pdf.setFont("helvetica", "normal")
    pdf.setFontSize(11)
    pdf.setTextColor(15, 23, 42)
    pdf.text(patientAge !== undefined ? `${patientAge} anos` : "No registrada", 18, 86)
    pdf.text(patient.email || "No registrado", 48, 86)
    drawWrappedText(patient.dentalChiefComplaint || patient.diagnosis || "Sin motivo registrado", 138, 86, 48, 4.5)

    drawSummaryCard(12, "Tratamientos", String(proposalTreatments.length), "slate")
    drawSummaryCard(72, "Aceptados o activos", String(acceptedCount), "sky")
    drawSummaryCard(132, "Total propuesto", `$${totalAmount.toLocaleString("es-AR")}`, "teal")

    let cursorY = 96
    pdf.setFont("helvetica", "bold")
    pdf.setFontSize(13)
    pdf.setTextColor(15, 23, 42)
    pdf.text("Detalle del plan", 12, cursorY)
    cursorY += 7

    proposalTreatments.forEach((treatment, index) => {
      const statusMeta = getDentalTreatmentStatusMeta(treatment.status)
      const pieceLabel = treatment.tooth ? `Pieza ${treatment.tooth}` : "Tratamiento general"
      const notes = treatment.notes?.trim() || "Sin observaciones adicionales"
      const descriptionLines = pdf.splitTextToSize(notes, 112)
      const cardHeight = Math.max(22, 16 + descriptionLines.length * 5)

      if (cursorY + cardHeight > 252) {
        pdf.addPage()
        pdf.setFillColor(248, 250, 252)
        pdf.rect(0, 0, 210, 297, "F")
        cursorY = 20
      }

      pdf.setFillColor(255, 255, 255)
      pdf.setDrawColor(226, 232, 240)
      pdf.roundedRect(12, cursorY, 186, cardHeight, 5, 5, "FD")

      pdf.setFont("helvetica", "bold")
      pdf.setFontSize(11)
      pdf.setTextColor(15, 23, 42)
      pdf.text(`${index + 1}. ${treatment.planName}`, 18, cursorY + 8)

      pdf.setFont("helvetica", "normal")
      pdf.setFontSize(9)
      pdf.setTextColor(71, 85, 105)
      pdf.text(pieceLabel, 18, cursorY + 14)
      pdf.text(`Estado: ${statusMeta?.label ?? treatment.status}`, 54, cursorY + 14)
      pdf.text(`Alta: ${treatment.createdAt}`, 104, cursorY + 14)

      pdf.setFont("helvetica", "normal")
      pdf.setFontSize(10)
      pdf.setTextColor(51, 65, 85)
      pdf.text(descriptionLines, 18, cursorY + 20)

      pdf.setFillColor(240, 253, 250)
      pdf.roundedRect(154, cursorY + 6, 34, 12, 4, 4, "F")
      pdf.setFont("helvetica", "bold")
      pdf.setFontSize(11)
      pdf.setTextColor(15, 118, 110)
      pdf.text(`$${treatment.amount.toLocaleString("es-AR")}`, 171, cursorY + 14, { align: "center" })

      cursorY += cardHeight + 5
    })

    if (cursorY + 38 > 280) {
      pdf.addPage()
      pdf.setFillColor(248, 250, 252)
      pdf.rect(0, 0, 210, 297, "F")
      cursorY = 20
    }

    pdf.setFillColor(255, 255, 255)
    pdf.setDrawColor(226, 232, 240)
    pdf.roundedRect(12, cursorY, 186, 30, 6, 6, "FD")
    pdf.setFont("helvetica", "bold")
    pdf.setFontSize(11)
    pdf.setTextColor(15, 23, 42)
    pdf.text("Observaciones de la propuesta", 18, cursorY + 8)
    pdf.setFont("helvetica", "normal")
    pdf.setFontSize(10)
    pdf.setTextColor(71, 85, 105)
    drawWrappedText(
      patient.dentalTreatmentPlan?.trim() ||
        "Presupuesto orientativo sujeto a evaluacion clinica y evolucion del tratamiento. Puede ajustarse segun materiales, controles o procedimientos adicionales.",
      18,
      cursorY + 15,
      174,
      4.5,
    )

    cursorY += 40
    pdf.setDrawColor(203, 213, 225)
    pdf.line(18, cursorY, 88, cursorY)
    pdf.line(122, cursorY, 192, cursorY)
    pdf.setFont("helvetica", "normal")
    pdf.setFontSize(9)
    pdf.setTextColor(100, 116, 139)
    pdf.text("Firma paciente / responsable", 53, cursorY + 5, { align: "center" })
    pdf.text("Firma clinica", 157, cursorY + 5, { align: "center" })
    pdf.text("Documento informativo no fiscal emitido desde ForClinics.", 105, 286, { align: "center" })

    const patientSlug = patientName.replaceAll(/\s+/g, "-").toLowerCase()
    pdf.save(`propuesta-dental-${patientSlug || "paciente"}-${format(new Date(), "yyyyMMdd")}.pdf`)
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
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <CardTitle className="text-base">Plan de tratamientos y presupuesto</CardTitle>
            <CardDescription>
              Arma tratamientos por pieza usando el catalogo dental, genera cobros reales y descarga una propuesta lista para compartir con el paciente.
            </CardDescription>
          </div>
          <Button type="button" variant="outline" onClick={() => void handleExportProposal()} disabled={treatments.length === 0}>
            <FileDown className="mr-2 h-4 w-4" />
            Emitir propuesta
          </Button>
        </div>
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
