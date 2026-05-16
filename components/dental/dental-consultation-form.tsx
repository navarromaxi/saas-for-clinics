"use client"

import { useEffect, useMemo, useState } from "react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { z } from "zod"
import { isValid, parseISO } from "date-fns"
import { format } from "date-fns"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { DentalOdontogramField } from "@/components/dental/dental-odontogram-field"
import { ProfessionalNameField } from "@/components/professionals/professional-name-field"
import {
  buildConsultationOdontogramBase,
  formatDentalToothRecord,
  getDentalToothStatusDisplayLabel,
  normalizeDentalOdontogram,
} from "@/lib/dental-odontogram"
import { planRequiresTooth } from "@/lib/dental-plan-catalog"
import { createDentalTreatmentFromPlan } from "@/lib/dental-treatments"
import { useClinic } from "@/lib/store"
import type {
  BillingPlan,
  DentalConsultation,
  DentalConsultationSupplyUsage,
  DentalToothRecord,
} from "@/lib/types"
import { toast } from "sonner"

const dentalConsultationSchema = z.object({
  branchId: z.string().min(1, "Selecciona una sucursal"),
  patientId: z.string().min(1, "Selecciona un paciente"),
  professionalName: z.string(),
  date: z.string().min(1, "La fecha es requerida"),
  type: z.string().min(1, "El tipo de consulta es requerido"),
  chiefComplaint: z.string(),
  findings: z.string(),
  procedures: z.string(),
  recommendations: z.string(),
  notes: z.string(),
}).superRefine((data, ctx) => {
  const parsedDate = parseISO(data.date)
  if (!isValid(parsedDate)) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["date"],
      message: "La fecha ingresada no es válida",
    })
  }
})

type DentalConsultationFormValues = z.infer<typeof dentalConsultationSchema>

export type DentalConsultationFormData = DentalConsultationFormValues & {
  odontogram: DentalToothRecord[]
  treatment?: {
    linkedTreatmentId?: string
    planId?: string
    planName: string
    tooth?: string
    amount: number
    notes?: string
    status: "aceptado" | "en_proceso" | "realizado"
  }
  suppliesUsed?: DentalConsultationSupplyUsage[]
  chargeNow: boolean
  chargedAmount?: number
}

interface DentalConsultationFormProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onSubmit: (data: DentalConsultationFormData) => Promise<void> | void
  consultationToEdit?: DentalConsultation | null
  initialPatientId?: string
}

function getDefaultValues(
  activeBranchId?: string,
  consultation?: DentalConsultation | null,
  initialPatientId?: string,
): DentalConsultationFormValues {
  if (consultation) {
    return {
      branchId: consultation.branchId ?? activeBranchId ?? "",
      patientId: consultation.patientId,
      professionalName: consultation.professionalName ?? "",
      date: consultation.date,
      type: consultation.type,
      chiefComplaint: consultation.chiefComplaint,
      findings: consultation.findings,
      procedures: consultation.procedures,
      recommendations: consultation.recommendations,
      notes: consultation.notes,
    }
  }

  return {
    branchId: activeBranchId ?? "",
    patientId: initialPatientId ?? "",
    professionalName: "",
    date: format(new Date(), "yyyy-MM-dd"),
    type: "Control",
    chiefComplaint: "",
    findings: "",
    procedures: "",
    recommendations: "",
    notes: "",
  }
}

export function DentalConsultationForm({
  open,
  onOpenChange,
  onSubmit,
  consultationToEdit,
  initialPatientId,
}: DentalConsultationFormProps) {
  const { patients, branches, billingPlans, supplies, getPatientDentalConsultations } = useClinic()
  const activeBranches = useMemo(() => branches.filter((branch) => branch.isActive), [branches])
  const activeSupplies = useMemo(() => supplies.filter((supply) => supply.isActive).sort((a, b) => a.name.localeCompare(b.name)), [supplies])
  const activePatients = useMemo(() => patients.filter((patient) => patient.status === "activo"), [patients])
  const [patientSearch, setPatientSearch] = useState("")
  const [odontogram, setOdontogram] = useState<DentalToothRecord[]>([])
  const [selectedTooth, setSelectedTooth] = useState("11")
  const [includeTreatment, setIncludeTreatment] = useState(false)
  const [includeSupplyConsumption, setIncludeSupplyConsumption] = useState(false)
  const [chargeNow, setChargeNow] = useState(false)
  const [treatmentPlanId, setTreatmentPlanId] = useState("")
  const [treatmentName, setTreatmentName] = useState("")
  const [treatmentTooth, setTreatmentTooth] = useState("")
  const [treatmentAmount, setTreatmentAmount] = useState("")
  const [treatmentNotes, setTreatmentNotes] = useState("")
  const [chargedAmount, setChargedAmount] = useState("")
  const [suppliesUsedDraft, setSuppliesUsedDraft] = useState<DentalConsultationSupplyUsage[]>([])

  const {
    register,
    handleSubmit,
    reset,
    setValue,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<DentalConsultationFormValues>({
    resolver: zodResolver(dentalConsultationSchema),
    defaultValues: getDefaultValues(activeBranches[0]?.id, consultationToEdit, initialPatientId),
  })

  const patientId = watch("patientId")
  const branchId = watch("branchId")
  const selectedPatient = useMemo(
    () => patients.find((patient) => patient.id === patientId),
    [patientId, patients],
  )
  const activeTreatmentPlans = useMemo(
    () => billingPlans.filter((plan) => plan.isActive).sort((a, b) => a.name.localeCompare(b.name)),
    [billingPlans],
  )
  const selectedTreatmentPlan = useMemo(
    () => activeTreatmentPlans.find((plan) => plan.id === treatmentPlanId),
    [activeTreatmentPlans, treatmentPlanId],
  )
  const patientConsultations = useMemo(
    () => (selectedPatient ? getPatientDentalConsultations(selectedPatient.id) : []),
    [getPatientDentalConsultations, selectedPatient],
  )
  const referenceToothRecord = useMemo(
    () => normalizeDentalOdontogram(selectedPatient?.dentalOdontogram).find((record) => record.tooth === selectedTooth),
    [selectedPatient?.dentalOdontogram, selectedTooth],
  )
  const previousToothConsultations = useMemo(
    () =>
      patientConsultations
        .filter((consultation) => consultation.id !== consultationToEdit?.id)
        .map((consultation) => ({
          consultation,
          toothRecord: consultation.odontogram.find((record) => record.tooth === selectedTooth),
        }))
        .filter((item) => item.toothRecord)
        .slice(0, 3),
    [consultationToEdit?.id, patientConsultations, selectedTooth],
  )

  const filteredPatients = useMemo(() => {
    const query = patientSearch.trim().toLowerCase()
    if (!query) return activePatients

    return activePatients.filter((patient) => {
      const fullName = `${patient.firstName} ${patient.lastName}`.toLowerCase()
      return fullName.includes(query) || patient.phone.toLowerCase().includes(query) || patient.cedula.toLowerCase().includes(query)
    })
  }, [activePatients, patientSearch])

  useEffect(() => {
    if (!branchId && activeBranches[0]) {
      setValue("branchId", activeBranches[0].id, { shouldDirty: false, shouldValidate: false })
    }
  }, [activeBranches, branchId, setValue])

  useEffect(() => {
    if (!open) return

    const initialPatient = patients.find(
      (patient) => patient.id === (consultationToEdit?.patientId ?? initialPatientId),
    )

    reset(getDefaultValues(activeBranches[0]?.id, consultationToEdit, initialPatientId))
    setPatientSearch("")
    setOdontogram(
      consultationToEdit
        ? normalizeDentalOdontogram(consultationToEdit.odontogram)
        : buildConsultationOdontogramBase(initialPatient?.dentalOdontogram),
    )
    setSelectedTooth(consultationToEdit?.odontogram[0]?.tooth ?? initialPatient?.dentalOdontogram?.[0]?.tooth ?? "11")
    setIncludeTreatment(Boolean(consultationToEdit?.treatment))
    setIncludeSupplyConsumption(Boolean(consultationToEdit?.suppliesUsed?.length))
    setChargeNow((consultationToEdit?.paymentSummary?.chargedAmount ?? 0) > 0)
    setTreatmentPlanId(consultationToEdit?.treatment?.planId ?? "")
    setTreatmentName(consultationToEdit?.treatment?.planName ?? "")
    setTreatmentTooth(consultationToEdit?.treatment?.tooth ?? "")
    setTreatmentAmount(consultationToEdit?.treatment ? String(consultationToEdit.treatment.amount) : "")
    setTreatmentNotes(consultationToEdit?.treatment?.notes ?? "")
    setChargedAmount(consultationToEdit?.paymentSummary ? String(consultationToEdit.paymentSummary.chargedAmount) : "")
    setSuppliesUsedDraft(consultationToEdit?.suppliesUsed ?? [])
  }, [activeBranches, consultationToEdit, initialPatientId, open, patients, reset])

  useEffect(() => {
    if (!chargeNow) {
      setChargedAmount("")
      return
    }

    if (!chargedAmount.trim() && treatmentAmount.trim()) {
      setChargedAmount(treatmentAmount)
    }
  }, [chargeNow, chargedAmount, treatmentAmount])

  useEffect(() => {
    if (!open || consultationToEdit) return
    setOdontogram(buildConsultationOdontogramBase(selectedPatient?.dentalOdontogram))
    setSelectedTooth(selectedPatient?.dentalOdontogram?.[0]?.tooth ?? "11")
  }, [consultationToEdit, open, selectedPatient?.dentalOdontogram, selectedPatient?.id])

  const handleSelectTreatmentPlan = (planId: string) => {
    if (planId === "__manual__") {
      setTreatmentPlanId("")
      setTreatmentName("")
      setTreatmentTooth("")
      setTreatmentAmount("")
      setTreatmentNotes("")
      return
    }

    setTreatmentPlanId(planId)
    const plan = activeTreatmentPlans.find((item) => item.id === planId)
    const draft = createDentalTreatmentFromPlan(plan as BillingPlan | undefined)
    setTreatmentName(draft.planName)
    setTreatmentAmount(draft.amount ? String(draft.amount) : "")
    setTreatmentNotes(draft.notes || "")
    if (!planRequiresTooth(plan)) {
      setTreatmentTooth("")
    }
  }

  const handleFormSubmit = async (data: DentalConsultationFormValues) => {
    let treatment: DentalConsultationFormData["treatment"] | undefined
    let suppliesUsed: DentalConsultationSupplyUsage[] | undefined
    let normalizedChargedAmount = 0

    if (includeTreatment) {
      const trimmedTreatmentName = treatmentName.trim()
      const numericAmount = Number(treatmentAmount)

      if (!trimmedTreatmentName) {
        toast.error("Selecciona o ingresa el tratamiento de esta consulta")
        return
      }

      if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
        toast.error("Ingresa un monto válido para el tratamiento")
        return
      }

      if (planRequiresTooth(selectedTreatmentPlan) && !treatmentTooth.trim()) {
        toast.error("Este tratamiento requiere indicar la pieza dental")
        return
      }

      if (chargeNow) {
        normalizedChargedAmount = Number(chargedAmount)

        if (!Number.isFinite(normalizedChargedAmount) || normalizedChargedAmount <= 0) {
          toast.error("Ingresa un monto válido para cobrar en esta consulta")
          return
        }

        if (normalizedChargedAmount > numericAmount) {
          toast.error("El cobro no puede ser mayor al monto total del tratamiento")
          return
        }
      }

      treatment = {
        linkedTreatmentId: consultationToEdit?.treatment?.linkedTreatmentId,
        planId: treatmentPlanId || undefined,
        planName: trimmedTreatmentName,
        tooth: treatmentTooth.trim() || undefined,
        amount: numericAmount,
        notes: treatmentNotes.trim() || undefined,
        status:
          normalizedChargedAmount >= numericAmount
            ? "realizado"
            : normalizedChargedAmount > 0
              ? "en_proceso"
              : "aceptado",
      }
    }

    if (includeSupplyConsumption) {
      const validSupplies = suppliesUsedDraft
        .map((item) => ({
          ...item,
          supplyName: item.supplyName.trim(),
          notes: item.notes?.trim() || undefined,
        }))
        .filter((item) => item.supplyId && item.supplyName && Number.isFinite(item.quantity) && item.quantity > 0)

      if (validSupplies.length === 0) {
        toast.error("Agrega al menos un insumo consumido en esta consulta")
        return
      }

      suppliesUsed = validSupplies
    }

    await onSubmit({
      ...data,
      professionalName: data.professionalName?.trim() || "",
      chiefComplaint: data.chiefComplaint?.trim() || "",
      findings: data.findings?.trim() || "",
      procedures: data.procedures?.trim() || "",
      recommendations: data.recommendations?.trim() || "",
      notes: data.notes?.trim() || "",
      odontogram: normalizeDentalOdontogram(odontogram),
      treatment,
      suppliesUsed,
      chargeNow,
      chargedAmount: normalizedChargedAmount,
    })

    reset(getDefaultValues(activeBranches[0]?.id, null, initialPatientId))
    setPatientSearch("")
    setOdontogram([])
    setIncludeTreatment(false)
    setIncludeSupplyConsumption(false)
    setChargeNow(false)
    setTreatmentPlanId("")
    setTreatmentName("")
    setTreatmentTooth("")
    setTreatmentAmount("")
    setTreatmentNotes("")
    setChargedAmount("")
    setSuppliesUsedDraft([])
    onOpenChange(false)
  }

  const addSupplyRow = () => {
    const firstSupply = activeSupplies[0]
    setSuppliesUsedDraft((prev) => [
      ...prev,
      {
        supplyId: firstSupply?.id ?? "",
        supplyName: firstSupply?.name ?? "",
        quantity: 1,
        unit: firstSupply?.unit ?? "unidad",
      },
    ])
  }

  const updateSupplyRow = (index: number, data: Partial<DentalConsultationSupplyUsage>) => {
    setSuppliesUsedDraft((prev) =>
      prev.map((item, itemIndex) => (itemIndex === index ? { ...item, ...data } : item)),
    )
  }

  const selectSupplyRow = (index: number, supplyId: string) => {
    const selectedSupply = activeSupplies.find((supply) => supply.id === supplyId)
    if (!selectedSupply) return
    updateSupplyRow(index, {
      supplyId: selectedSupply.id,
      supplyName: selectedSupply.name,
      unit: selectedSupply.unit,
    })
  }

  const removeSupplyRow = (index: number) => {
    setSuppliesUsedDraft((prev) => prev.filter((_, itemIndex) => itemIndex !== index))
  }

  const handleFormError = () => {
    toast.error("Revisa los datos de la consulta antes de guardar")
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-4xl">
        <DialogHeader>
          <DialogTitle>{consultationToEdit ? "Editar consulta odontológica" : "Nueva consulta odontológica"}</DialogTitle>
        </DialogHeader>

        <form onSubmit={handleSubmit(handleFormSubmit, handleFormError)} className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            <div className="space-y-1.5">
              <Label>Sucursal *</Label>
              <Select value={branchId} onValueChange={(value) => setValue("branchId", value, { shouldDirty: true, shouldValidate: true })}>
                <SelectTrigger>
                  <SelectValue placeholder="Seleccionar sucursal" />
                </SelectTrigger>
                <SelectContent>
                  {activeBranches.map((branch) => (
                    <SelectItem key={branch.id} value={branch.id}>
                      {branch.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {errors.branchId ? <p className="text-xs text-destructive">{errors.branchId.message}</p> : null}
            </div>

            <div className="space-y-1.5 xl:col-span-2">
              <Label>Paciente *</Label>
              <Input
                value={patientSearch}
                onChange={(event) => setPatientSearch(event.target.value)}
                placeholder="Buscar por nombre, teléfono o cédula"
              />
              <Select value={patientId} onValueChange={(value) => setValue("patientId", value, { shouldDirty: true, shouldValidate: true })}>
                <SelectTrigger>
                  <SelectValue placeholder="Seleccionar paciente" />
                </SelectTrigger>
                <SelectContent>
                  {filteredPatients.map((patient) => (
                    <SelectItem key={patient.id} value={patient.id}>
                      {patient.firstName} {patient.lastName} - {patient.phone || patient.cedula}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {errors.patientId ? <p className="text-xs text-destructive">{errors.patientId.message}</p> : null}
            </div>

            <div className="space-y-1.5">
              <Label>Fecha *</Label>
              <Input type="date" {...register("date")} />
              {errors.date ? <p className="text-xs text-destructive">{errors.date.message}</p> : null}
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <ProfessionalNameField
              value={watch("professionalName")}
              onChange={(value) => setValue("professionalName", value, { shouldDirty: true, shouldValidate: true })}
              label="Profesional"
              inputId="dentalConsultationProfessionalName"
              placeholder="Ej: Dra. Ana Gomez"
            />
            <div className="space-y-1.5">
              <Label>Tipo de consulta *</Label>
              <Input {...register("type")} placeholder="Ej: Control, urgencia, tratamiento" />
              {errors.type ? <p className="text-xs text-destructive">{errors.type.message}</p> : null}
            </div>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Motivo de consulta</Label>
              <Textarea {...register("chiefComplaint")} rows={3} placeholder="Qué trae hoy al paciente" />
            </div>
            <div className="space-y-1.5">
              <Label>Hallazgos clínicos</Label>
              <Textarea {...register("findings")} rows={3} placeholder="Qué encontraste en la consulta" />
            </div>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Procedimientos realizados</Label>
              <Textarea {...register("procedures")} rows={3} placeholder="Qué hiciste en esta consulta" />
            </div>
            <div className="space-y-1.5">
              <Label>Indicaciones / plan siguiente</Label>
              <Textarea {...register("recommendations")} rows={3} placeholder="Qué sigue o qué quedó indicado" />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label>Notas adicionales</Label>
            <Textarea {...register("notes")} rows={3} placeholder="Observaciones libres de la consulta" />
          </div>

          <DentalOdontogramField
            records={odontogram}
            onChange={setOdontogram}
            onSelectedToothChange={setSelectedTooth}
            title="Odontograma de esta consulta"
            description="Trabaja sobre el mapa actual del paciente. Al guardar la consulta, este odontograma se actualiza en la ficha."
          />

          {selectedPatient ? (
            <div className="rounded-xl border bg-muted/20 p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold">Referencia clínica de la pieza {selectedTooth}</p>
                  <p className="text-xs text-muted-foreground">
                    Este bloque es solo informativo. Las notas nuevas se cargan limpias en esta consulta.
                  </p>
                </div>
              </div>

              <div className="mt-4 grid gap-4 lg:grid-cols-2">
                <div className="rounded-xl border bg-background p-3">
                  <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Estado actual del paciente</p>
                  {referenceToothRecord ? (
                    <div className="mt-2 space-y-2">
                      <p className="text-sm font-medium">
                        {formatDentalToothRecord(referenceToothRecord)} · {getDentalToothStatusDisplayLabel(referenceToothRecord)}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {referenceToothRecord.notes?.trim() || "Sin nota clínica activa en el odontograma actual."}
                      </p>
                    </div>
                  ) : (
                    <p className="mt-2 text-sm text-muted-foreground">Esta pieza no tiene un estado guardado en el odontograma actual.</p>
                  )}
                </div>

                <div className="rounded-xl border bg-background p-3">
                  <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Últimas consultas de esta pieza</p>
                  {previousToothConsultations.length > 0 ? (
                    <div className="mt-2 space-y-3">
                      {previousToothConsultations.map(({ consultation, toothRecord }) => (
                        <div key={`${consultation.id}-${selectedTooth}`} className="rounded-lg border border-dashed p-3">
                          <p className="text-sm font-medium">
                            {consultation.date} · {consultation.type}
                          </p>
                          <p className="mt-1 text-xs text-muted-foreground">
                            {toothRecord ? `${formatDentalToothRecord(toothRecord)} · ${getDentalToothStatusDisplayLabel(toothRecord)}` : "Sin detalle"}
                          </p>
                          <p className="mt-2 text-xs text-muted-foreground">
                            {toothRecord?.notes?.trim() || consultation.procedures?.trim() || consultation.findings?.trim() || "Sin texto clínico registrado para esta pieza."}
                          </p>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="mt-2 text-sm text-muted-foreground">No hay antecedentes previos cargados para esta pieza.</p>
                  )}
                </div>
              </div>
            </div>
          ) : null}

          <div className="space-y-4 rounded-xl border p-4">
            <label className="flex items-center gap-3">
              <Checkbox checked={includeTreatment} onCheckedChange={(checked) => setIncludeTreatment(checked === true)} />
              <div>
                <p className="text-sm font-semibold">Incluye tratamiento</p>
                <p className="text-xs text-muted-foreground">
                  Si en esta consulta se indicó o realizó un tratamiento, podés registrarlo acá mismo.
                </p>
              </div>
            </label>

            {includeTreatment ? (
              <div className="grid gap-4">
                <div className="grid gap-4 lg:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label>Tratamiento base</Label>
                    <Select value={treatmentPlanId || "__manual__"} onValueChange={handleSelectTreatmentPlan}>
                      <SelectTrigger>
                        <SelectValue placeholder="Seleccionar del catálogo" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="__manual__">No está en el catálogo</SelectItem>
                        {activeTreatmentPlans.map((plan) => (
                          <SelectItem key={plan.id} value={plan.id}>
                            {plan.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <Label>Nombre del tratamiento</Label>
                    <Input
                      value={treatmentName}
                      onChange={(event) => setTreatmentName(event.target.value)}
                      placeholder={treatmentPlanId ? "Nombre tomado del catálogo o editable" : "Ej: Restauración resina"}
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label>Pieza dental</Label>
                    <Input
                      value={treatmentTooth}
                      onChange={(event) => setTreatmentTooth(event.target.value)}
                      placeholder={planRequiresTooth(selectedTreatmentPlan) ? "Ej: 16" : "Opcional"}
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label>Monto</Label>
                    <Input
                      type="number"
                      min="0"
                      step="0.01"
                      value={treatmentAmount}
                      onChange={(event) => setTreatmentAmount(event.target.value)}
                      placeholder="0"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label>Notas del tratamiento</Label>
                  <Textarea
                    value={treatmentNotes}
                    onChange={(event) => setTreatmentNotes(event.target.value)}
                    rows={2}
                    placeholder="Aclaraciones del tratamiento, materiales o prioridad."
                  />
                </div>

                <label className="flex items-center gap-3">
                  <Checkbox checked={chargeNow} onCheckedChange={(checked) => setChargeNow(checked === true)} />
                  <div>
                    <p className="text-sm font-semibold">Cobrado en esta consulta</p>
                    <p className="text-xs text-muted-foreground">
                      Si lo marcás, el pago se crea como pagado. Si no, igualmente se genera en Pagos pero queda pendiente.
                    </p>
                  </div>
                </label>
                {chargeNow ? (
                  <div className="space-y-1.5">
                    <Label>Monto cobrado ahora</Label>
                    <Input
                      type="number"
                      min="0"
                      step="0.01"
                      value={chargedAmount}
                      onChange={(event) => setChargedAmount(event.target.value)}
                      placeholder="0"
                    />
                    <p className="text-xs text-muted-foreground">
                      Si cobras menos que el total, el saldo restante se generará automáticamente como pendiente en Pagos.
                    </p>
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>

          <div className="space-y-4 rounded-xl border p-4">
            <label className="flex items-center gap-3">
              <Checkbox
                checked={includeSupplyConsumption}
                onCheckedChange={(checked) => setIncludeSupplyConsumption(checked === true)}
              />
              <div>
                <p className="text-sm font-semibold">Incluye consumo de insumos</p>
                <p className="text-xs text-muted-foreground">
                  Si en esta consulta se usaron materiales, puedes registrarlos y descontar stock automáticamente.
                </p>
              </div>
            </label>

            {includeSupplyConsumption ? (
              <div className="space-y-3">
                {consultationToEdit ? (
                  <p className="rounded-lg border border-dashed px-3 py-2 text-xs text-muted-foreground">
                    En edición solo se muestra el consumo registrado. Para evitar duplicar descuentos, los nuevos egresos de stock se cargan desde una consulta nueva.
                  </p>
                ) : null}

                {suppliesUsedDraft.length === 0 ? (
                  <p className="text-sm text-muted-foreground">Todavía no agregaste insumos consumidos.</p>
                ) : (
                  suppliesUsedDraft.map((item, index) => (
                    <div key={`${item.supplyId}-${index}`} className="grid gap-3 rounded-lg border p-3 lg:grid-cols-[1.8fr_0.7fr_1fr_auto]">
                      <div className="space-y-1.5">
                        <Label>Insumo</Label>
                        <Select
                          value={item.supplyId}
                          onValueChange={(value) => selectSupplyRow(index, value)}
                          disabled={Boolean(consultationToEdit)}
                        >
                          <SelectTrigger>
                            <SelectValue placeholder="Seleccionar insumo" />
                          </SelectTrigger>
                          <SelectContent>
                            {activeSupplies.map((supply) => (
                              <SelectItem key={supply.id} value={supply.id}>
                                {supply.name}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>

                      <div className="space-y-1.5">
                        <Label>Cantidad</Label>
                        <Input
                          type="number"
                          min="0"
                          step="0.01"
                          value={item.quantity}
                          onChange={(event) => updateSupplyRow(index, { quantity: Number(event.target.value) })}
                          disabled={Boolean(consultationToEdit)}
                        />
                      </div>

                      <div className="space-y-1.5">
                        <Label>Nota</Label>
                        <Input
                          value={item.notes ?? ""}
                          onChange={(event) => updateSupplyRow(index, { notes: event.target.value })}
                          placeholder={item.unit ? `Unidad: ${item.unit}` : "Opcional"}
                          disabled={Boolean(consultationToEdit)}
                        />
                      </div>

                      {!consultationToEdit ? (
                        <div className="flex items-end">
                          <Button type="button" variant="outline" onClick={() => removeSupplyRow(index)}>
                            Quitar
                          </Button>
                        </div>
                      ) : null}
                    </div>
                  ))
                )}

                {!consultationToEdit ? (
                  <div className="flex justify-start">
                    <Button type="button" variant="outline" onClick={addSupplyRow}>
                      Agregar insumo
                    </Button>
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={isSubmitting}>
              Cancelar
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? "Guardando..." : consultationToEdit ? "Guardar cambios" : "Registrar consulta"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}
