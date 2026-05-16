"use client"

import { type ReactNode, useEffect, useMemo, useState } from "react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { format, isValid, parseISO } from "date-fns"
import { z } from "zod"
import { DentalOdontogramField } from "@/components/dental/dental-odontogram-field"
import { ProfessionalNameField } from "@/components/professionals/professional-name-field"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { planRequiresTooth } from "@/lib/dental-plan-catalog"
import {
  buildConsultationOdontogramBase,
  formatDentalToothRecord,
  getDentalToothStatusDisplayLabel,
  normalizeDentalOdontogram,
} from "@/lib/dental-odontogram"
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
    status: "presupuestado" | "cancelado"
  }
  suppliesUsed?: DentalConsultationSupplyUsage[]
  chargeNow: boolean
  chargedAmount?: number
  paymentMethod?: "efectivo" | "transferencia" | "seguro" | "tarjeta_debito" | "tarjeta_credito"
}

interface DentalConsultationFormProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onSubmit: (data: DentalConsultationFormData) => Promise<void> | void
  consultationToEdit?: DentalConsultation | null
  initialPatientId?: string
}

function FormSection({
  eyebrow,
  title,
  description,
  children,
  className = "",
}: {
  eyebrow?: string
  title: string
  description?: string
  children: ReactNode
  className?: string
}) {
  return (
    <section className={`rounded-2xl border border-slate-200 bg-white/95 p-5 shadow-sm shadow-slate-200/50 ${className}`}>
      <div className="mb-4 space-y-1">
        {eyebrow ? (
          <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-teal-700">{eyebrow}</p>
        ) : null}
        <div>
          <h3 className="text-base font-semibold text-slate-900">{title}</h3>
          {description ? <p className="text-sm text-slate-500">{description}</p> : null}
        </div>
      </div>
      {children}
    </section>
  )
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
  const activeSupplies = useMemo(
    () => supplies.filter((supply) => supply.isActive).sort((a, b) => a.name.localeCompare(b.name)),
    [supplies],
  )
  const activePatients = useMemo(() => patients.filter((patient) => patient.status === "activo"), [patients])
  const [patientSearch, setPatientSearch] = useState("")
  const [odontogram, setOdontogram] = useState<DentalToothRecord[]>([])
  const [selectedTooth, setSelectedTooth] = useState("11")
  const [includeTreatment, setIncludeTreatment] = useState(false)
  const [includeSupplyConsumption, setIncludeSupplyConsumption] = useState(false)
  const [chargeNow, setChargeNow] = useState(false)
  const [treatmentPlanId, setTreatmentPlanId] = useState("")
  const [treatmentPlanSearch, setTreatmentPlanSearch] = useState("")
  const [treatmentName, setTreatmentName] = useState("")
  const [treatmentTooth, setTreatmentTooth] = useState("")
  const [treatmentAmount, setTreatmentAmount] = useState("")
  const [treatmentNotes, setTreatmentNotes] = useState("")
  const [chargedAmount, setChargedAmount] = useState("")
  const [paymentMethod, setPaymentMethod] = useState<"efectivo" | "transferencia" | "seguro" | "tarjeta_debito" | "tarjeta_credito">("efectivo")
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
  const filteredTreatmentPlans = useMemo(() => {
    const query = treatmentPlanSearch.trim().toLowerCase()
    if (!query) return activeTreatmentPlans
    return activeTreatmentPlans.filter((plan) =>
      plan.name.toLowerCase().includes(query) ||
      (plan.dentalCategory ?? "").toLowerCase().includes(query) ||
      (plan.description ?? "").toLowerCase().includes(query),
    )
  }, [activeTreatmentPlans, treatmentPlanSearch])
  const selectedPatientLabel = useMemo(() => {
    if (!selectedPatient) return "Sin paciente seleccionado"
    return `${selectedPatient.firstName} ${selectedPatient.lastName}`
  }, [selectedPatient])
  const consultationType = watch("type")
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
    setSelectedTooth(consultationToEdit?.odontogram[0]?.tooth ?? "")
    setIncludeTreatment(Boolean(consultationToEdit?.treatment))
    setIncludeSupplyConsumption(Boolean(consultationToEdit?.suppliesUsed?.length))
    setChargeNow((consultationToEdit?.paymentSummary?.chargedAmount ?? 0) > 0)
    setTreatmentPlanId(consultationToEdit?.treatment?.planId ?? "")
    setTreatmentPlanSearch("")
    setTreatmentName(consultationToEdit?.treatment?.planName ?? "")
    setTreatmentTooth(consultationToEdit?.treatment?.tooth ?? "")
    setTreatmentAmount(consultationToEdit?.treatment ? String(consultationToEdit.treatment.amount) : "")
    setTreatmentNotes(consultationToEdit?.treatment?.notes ?? "")
    setChargedAmount(consultationToEdit?.paymentSummary ? String(consultationToEdit.paymentSummary.chargedAmount) : "")
    setPaymentMethod("efectivo")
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
    setSelectedTooth("")
  }, [consultationToEdit, open, selectedPatient?.dentalOdontogram, selectedPatient?.id])

  useEffect(() => {
    if (!open || consultationToEdit || !includeTreatment) return
    setTreatmentTooth(selectedTooth.trim())
  }, [consultationToEdit, includeTreatment, open, selectedTooth])

  const handleSelectTreatmentPlan = (planId: string) => {
    if (planId === "__manual__") {
      setTreatmentPlanId("")
      setTreatmentPlanSearch("")
      setTreatmentName("")
      setTreatmentTooth(selectedTooth.trim())
      setTreatmentAmount("")
      setTreatmentNotes("")
      return
    }

      setTreatmentPlanId(planId)
    const plan = activeTreatmentPlans.find((item) => item.id === planId)
    const draft = createDentalTreatmentFromPlan(plan as BillingPlan | undefined)
    setTreatmentName(draft.planName)
    setTreatmentTooth(selectedTooth.trim())
    setTreatmentAmount(draft.amount ? String(draft.amount) : "")
    setTreatmentNotes("")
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

        const allowsZeroCharge = paymentMethod === "seguro"

        if (!Number.isFinite(normalizedChargedAmount) || normalizedChargedAmount < 0 || (!allowsZeroCharge && normalizedChargedAmount <= 0)) {
          toast.error(allowsZeroCharge ? "Ingresa un monto válido o deja 0 para cobrarlo luego al seguro" : "Ingresa un monto válido para cobrar en esta consulta")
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
        status: "presupuestado",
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
      paymentMethod: chargeNow ? paymentMethod : undefined,
    })

    reset(getDefaultValues(activeBranches[0]?.id, null, initialPatientId))
    setPatientSearch("")
    setOdontogram([])
    setIncludeTreatment(false)
    setIncludeSupplyConsumption(false)
    setChargeNow(false)
    setTreatmentPlanId("")
    setTreatmentPlanSearch("")
    setTreatmentName("")
    setTreatmentTooth("")
    setTreatmentAmount("")
    setTreatmentNotes("")
    setChargedAmount("")
    setPaymentMethod("efectivo")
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
      <DialogContent className="max-h-[92vh] overflow-y-auto border-slate-200 bg-[linear-gradient(180deg,rgba(240,253,250,0.92),rgba(255,255,255,1)_18rem)] p-0 sm:max-w-5xl">
        <DialogHeader className="border-b border-slate-200 px-6 pb-5 pt-6">
          <DialogTitle className="text-xl font-semibold text-slate-950">
            {consultationToEdit ? "Editar consulta odontológica" : "Nueva consulta odontológica"}
          </DialogTitle>
          <p className="mt-1 max-w-3xl text-sm text-slate-500">
            Organiza la consulta en bloques cortos: primero datos base, luego el registro clínico y al final tratamiento, cobro e insumos.
          </p>
        </DialogHeader>

        <form onSubmit={handleSubmit(handleFormSubmit, handleFormError)} className="space-y-5 px-6 pb-24 pt-5">
          <section className="rounded-3xl border border-teal-100 bg-[radial-gradient(circle_at_top_left,rgba(45,212,191,0.18),transparent_35%),linear-gradient(135deg,rgba(255,255,255,0.98),rgba(240,253,250,0.95))] p-5 shadow-sm shadow-teal-100/70">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="space-y-2">
                <p className="text-[11px] font-semibold uppercase tracking-[0.28em] text-teal-700">
                  {consultationToEdit ? "Edición activa" : "Carga guiada"}
                </p>
                <div>
                  <h2 className="text-lg font-semibold text-slate-950">{selectedPatientLabel}</h2>
                  <p className="text-sm text-slate-500">
                    {selectedPatient
                      ? `${watch("date") || "Sin fecha"} · ${consultationType?.trim() || "Tipo sin definir"}${selectedTooth ? ` · Pieza activa ${selectedTooth}` : ""}`
                      : "Selecciona un paciente para empezar la carga."}
                  </p>
                </div>
              </div>
              {selectedPatient || includeTreatment || includeSupplyConsumption || chargeNow ? (
                <div className="flex flex-wrap gap-2 text-xs">
                  {selectedPatient ? (
                    <span className="rounded-full border border-teal-200 bg-white/80 px-3 py-1 font-medium text-slate-700">
                      Paciente seleccionado
                    </span>
                  ) : null}
                  {includeTreatment ? (
                    <span className="rounded-full border border-slate-200 bg-white/80 px-3 py-1 font-medium text-slate-700">
                      Tratamiento incluido
                    </span>
                  ) : null}
                  {includeSupplyConsumption ? (
                    <span className="rounded-full border border-slate-200 bg-white/80 px-3 py-1 font-medium text-slate-700">
                      {suppliesUsedDraft.length || 0} insumo(s)
                    </span>
                  ) : null}
                  {chargeNow ? (
                    <span className="rounded-full border border-slate-200 bg-white/80 px-3 py-1 font-medium text-slate-700">
                      Cobro en esta consulta
                    </span>
                  ) : null}
                </div>
              ) : null}
            </div>
          </section>

          <FormSection
            eyebrow="Paso 1"
            title="Datos base de la consulta"
            description="Completa primero el contexto administrativo para que el resto del registro quede orientado al paciente correcto."
            className="bg-slate-50/70"
          >
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
              <div className="space-y-1.5">
                <Label>Sucursal *</Label>
                <Select value={branchId} onValueChange={(value) => setValue("branchId", value, { shouldDirty: true, shouldValidate: true })}>
                  <SelectTrigger className="bg-white">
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
                  className="bg-white"
                  value={patientSearch}
                  onChange={(event) => setPatientSearch(event.target.value)}
                  placeholder="Buscar por nombre, teléfono o cédula"
                />
                <Select value={patientId} onValueChange={(value) => setValue("patientId", value, { shouldDirty: true, shouldValidate: true })}>
                  <SelectTrigger className="bg-white">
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
                <Input className="bg-white" type="date" {...register("date")} />
                {errors.date ? <p className="text-xs text-destructive">{errors.date.message}</p> : null}
              </div>
            </div>

            <div className="mt-4 grid gap-4 md:grid-cols-2">
              <ProfessionalNameField
                value={watch("professionalName")}
                onChange={(value) => setValue("professionalName", value, { shouldDirty: true, shouldValidate: true })}
                label="Profesional que atiende"
                inputId="dentalConsultationProfessionalName"
                placeholder="Ej: Dra. Ana Gomez"
              />
              <div className="space-y-1.5">
                <Label>Tipo de consulta *</Label>
                <Input className="bg-white" {...register("type")} placeholder="Ej: Control, urgencia, tratamiento" />
                {errors.type ? <p className="text-xs text-destructive">{errors.type.message}</p> : null}
              </div>
            </div>
          </FormSection>

          <FormSection
            eyebrow="Paso 2"
            title="Registro clínico"
            description="Agrupa la consulta en cuatro preguntas concretas para que la carga sea más rápida de recorrer."
          >
            <div className="grid gap-4 lg:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Motivo de consulta</Label>
                <Textarea className="min-h-[116px] bg-slate-50/60" {...register("chiefComplaint")} rows={4} placeholder="Qué trae hoy al paciente" />
              </div>
              <div className="space-y-1.5">
                <Label>Hallazgos clínicos</Label>
                <Textarea className="min-h-[116px] bg-slate-50/60" {...register("findings")} rows={4} placeholder="Qué encontraste en la consulta" />
              </div>
              <div className="space-y-1.5">
                <Label>Procedimientos realizados</Label>
                <Textarea className="min-h-[116px] bg-slate-50/60" {...register("procedures")} rows={4} placeholder="Qué hiciste en esta consulta" />
              </div>
              <div className="space-y-1.5">
                <Label>Indicaciones / plan siguiente</Label>
                <Textarea className="min-h-[116px] bg-slate-50/60" {...register("recommendations")} rows={4} placeholder="Qué sigue o qué quedó indicado" />
              </div>
            </div>

            <div className="mt-4 space-y-1.5">
              <Label>Notas adicionales</Label>
              <Textarea className="min-h-[96px] bg-slate-50/60" {...register("notes")} rows={3} placeholder="Observaciones libres de la consulta" />
            </div>
          </FormSection>

          <FormSection
            eyebrow="Paso 3"
            title="Odontograma y referencia rápida"
            description="Trabaja sobre el mapa actual del paciente y consulta el antecedente de la pieza elegida sin mezclarlo con la carga nueva."
          >
            <DentalOdontogramField
              records={odontogram}
              onChange={setOdontogram}
              onSelectedToothChange={setSelectedTooth}
              title="Odontograma de esta consulta"
              description="Al guardar la consulta, este odontograma se actualiza en la ficha del paciente."
            />

            {selectedPatient ? (
              <div className="mt-4 rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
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
          </FormSection>

          <FormSection
            eyebrow="Paso 4"
            title="Tratamiento y cobro"
            description="Activa este bloque solo si la consulta necesita dejar un tratamiento presupuestado o registrar un cobro inmediato."
          >
            <div className="space-y-4">
              <label className="flex items-center gap-3 rounded-2xl border border-dashed border-slate-300 bg-slate-50/70 px-4 py-3">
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
                      <Input
                        className="mb-2 bg-slate-50/70"
                        value={treatmentPlanSearch}
                        onChange={(event) => setTreatmentPlanSearch(event.target.value)}
                        placeholder="Buscar en el catálogo por nombre o categoría"
                      />
                      <Select value={treatmentPlanId || "__manual__"} onValueChange={handleSelectTreatmentPlan}>
                        <SelectTrigger className="bg-slate-50/70">
                          <SelectValue placeholder="Seleccionar del catálogo" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="__manual__">Otro</SelectItem>
                          {filteredTreatmentPlans.map((plan) => (
                            <SelectItem key={plan.id} value={plan.id}>
                              {plan.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      {treatmentPlanSearch.trim() && filteredTreatmentPlans.length === 0 ? (
                        <p className="text-xs text-muted-foreground">No hay resultados para esa búsqueda.</p>
                      ) : null}
                    </div>

                    <div className="space-y-1.5">
                      <Label>Nombre del tratamiento</Label>
                      <Input
                        className="bg-slate-50/70"
                        value={treatmentName}
                        onChange={(event) => setTreatmentName(event.target.value)}
                        placeholder={treatmentPlanId ? "Nombre tomado del catálogo o editable" : "Ej: Restauración resina"}
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label>Pieza dental</Label>
                      <Input
                        className="bg-slate-50/70"
                        value={treatmentTooth}
                        onChange={(event) => setTreatmentTooth(event.target.value)}
                        placeholder={planRequiresTooth(selectedTreatmentPlan) ? "Ej: 16" : "Opcional"}
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label>Monto</Label>
                      <Input
                        className="bg-slate-50/70"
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
                      className="min-h-[88px] bg-slate-50/70"
                      value={treatmentNotes}
                      onChange={(event) => setTreatmentNotes(event.target.value)}
                      rows={2}
                      placeholder="Aclaraciones del tratamiento, materiales o prioridad."
                    />
                  </div>

                  <label className="flex items-center gap-3 rounded-2xl border border-dashed border-emerald-300 bg-emerald-50/60 px-4 py-3">
                    <Checkbox checked={chargeNow} onCheckedChange={(checked) => setChargeNow(checked === true)} />
                    <div>
                      <p className="text-sm font-semibold">Cobrado en esta consulta</p>
                      <p className="text-xs text-muted-foreground">
                        Si lo marcás, el pago se crea como pagado. Si no, igualmente se genera en Pagos pero queda pendiente.
                      </p>
                    </div>
                  </label>

                  {chargeNow ? (
                    <div className="grid gap-4 lg:grid-cols-2">
                      <div className="space-y-1.5">
                        <Label>Método de pago</Label>
                        <Select value={paymentMethod} onValueChange={(value) => setPaymentMethod(value as typeof paymentMethod)}>
                          <SelectTrigger className="bg-slate-50/70">
                            <SelectValue placeholder="Seleccionar método" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="efectivo">Efectivo</SelectItem>
                            <SelectItem value="transferencia">Transferencia</SelectItem>
                            <SelectItem value="tarjeta_debito">Tarjeta de débito</SelectItem>
                            <SelectItem value="tarjeta_credito">Tarjeta de crédito</SelectItem>
                            <SelectItem value="seguro">Seguro</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>

                      <div className="space-y-1.5">
                        <Label>Monto cobrado ahora</Label>
                        <Input
                          className="bg-slate-50/70"
                          type="number"
                          min="0"
                          step="0.01"
                          value={chargedAmount}
                          onChange={(event) => setChargedAmount(event.target.value)}
                          placeholder="0"
                        />
                        <p className="text-xs text-muted-foreground">
                          Si cobras menos que el total, el saldo restante se generará automáticamente como pendiente en Pagos. Si el pagador es un seguro, puedes dejar `0` y el total quedará pendiente para cobrar después.
                        </p>
                      </div>
                    </div>
                  ) : null}
                </div>
              ) : null}
            </div>
          </FormSection>

          <FormSection
            eyebrow="Paso 5"
            title="Insumos utilizados"
            description="Activa este bloque solo si necesitas descontar materiales usados en la consulta."
          >
            <div className="space-y-4">
              <label className="flex items-center gap-3 rounded-2xl border border-dashed border-slate-300 bg-slate-50/70 px-4 py-3">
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
                      <div key={`${item.supplyId}-${index}`} className="grid gap-3 rounded-2xl border border-slate-200 bg-slate-50/60 p-3 lg:grid-cols-[1.8fr_0.7fr_1fr_auto]">
                        <div className="space-y-1.5">
                          <Label>Insumo</Label>
                          <Select
                            value={item.supplyId}
                            onValueChange={(value) => selectSupplyRow(index, value)}
                            disabled={Boolean(consultationToEdit)}
                          >
                            <SelectTrigger className="bg-white">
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
                            className="bg-white"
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
                            className="bg-white"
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
          </FormSection>

          <div className="sticky bottom-0 -mx-6 border-t border-slate-200 bg-white/95 px-6 py-4 backdrop-blur">
            <div className="flex items-center justify-between gap-3">
              <p className="text-xs text-slate-500">
                {includeTreatment ? "Consulta con tratamiento" : "Consulta sin tratamiento"} · {includeSupplyConsumption ? "con insumos" : "sin insumos"}
              </p>
              <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={isSubmitting}>
                  Cancelar
                </Button>
                <Button type="submit" disabled={isSubmitting}>
                  {isSubmitting ? "Guardando..." : consultationToEdit ? "Guardar cambios" : "Registrar consulta"}
                </Button>
              </div>
            </div>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}
