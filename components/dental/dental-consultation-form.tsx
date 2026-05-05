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
import { normalizeDentalOdontogram } from "@/lib/dental-odontogram"
import { planRequiresTooth } from "@/lib/dental-plan-catalog"
import { createDentalTreatmentFromPlan } from "@/lib/dental-treatments"
import { useClinic } from "@/lib/store"
import type { BillingPlan, DentalConsultation, DentalToothRecord } from "@/lib/types"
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
      message: "La fecha ingresada no es v�lida",
    })
  }
})

type DentalConsultationFormValues = z.infer<typeof dentalConsultationSchema>

export type DentalConsultationFormData = DentalConsultationFormValues & {
  odontogram: DentalToothRecord[]
  treatment?: {
    planId?: string
    planName: string
    tooth?: string
    amount: number
    notes?: string
    status: "aceptado" | "realizado"
  }
  chargeNow: boolean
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
  const { patients, branches, billingPlans } = useClinic()
  const activeBranches = useMemo(() => branches.filter((branch) => branch.isActive), [branches])
  const activePatients = useMemo(() => patients.filter((patient) => patient.status === "activo"), [patients])
  const [patientSearch, setPatientSearch] = useState("")
  const [odontogram, setOdontogram] = useState<DentalToothRecord[]>([])
  const [includeTreatment, setIncludeTreatment] = useState(false)
  const [chargeNow, setChargeNow] = useState(false)
  const [treatmentPlanId, setTreatmentPlanId] = useState("")
  const [treatmentName, setTreatmentName] = useState("")
  const [treatmentTooth, setTreatmentTooth] = useState("")
  const [treatmentAmount, setTreatmentAmount] = useState("")
  const [treatmentNotes, setTreatmentNotes] = useState("")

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
        : normalizeDentalOdontogram(initialPatient?.dentalOdontogram),
    )
    setIncludeTreatment(false)
    setChargeNow(false)
    setTreatmentPlanId("")
    setTreatmentName("")
    setTreatmentTooth("")
    setTreatmentAmount("")
    setTreatmentNotes("")
  }, [activeBranches, consultationToEdit, initialPatientId, open, patients, reset])

  useEffect(() => {
    if (!open || consultationToEdit) return
    setOdontogram(normalizeDentalOdontogram(selectedPatient?.dentalOdontogram))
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

    if (includeTreatment) {
      const trimmedTreatmentName = treatmentName.trim()
      const numericAmount = Number(treatmentAmount)

      if (!trimmedTreatmentName) {
        toast.error("Selecciona o ingresa el tratamiento de esta consulta")
        return
      }

      if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
        toast.error("Ingresa un monto v�lido para el tratamiento")
        return
      }

      if (planRequiresTooth(selectedTreatmentPlan) && !treatmentTooth.trim()) {
        toast.error("Este tratamiento requiere indicar la pieza dental")
        return
      }

      treatment = {
        planId: treatmentPlanId || undefined,
        planName: trimmedTreatmentName,
        tooth: treatmentTooth.trim() || undefined,
        amount: numericAmount,
        notes: treatmentNotes.trim() || undefined,
        status: chargeNow ? "realizado" : "aceptado",
      }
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
      chargeNow,
    })

    reset(getDefaultValues(activeBranches[0]?.id, null, initialPatientId))
    setPatientSearch("")
    setOdontogram([])
    setIncludeTreatment(false)
    setChargeNow(false)
    setTreatmentPlanId("")
    setTreatmentName("")
    setTreatmentTooth("")
    setTreatmentAmount("")
    setTreatmentNotes("")
    onOpenChange(false)
  }

  const handleFormError = () => {
    toast.error("Revisa los datos de la consulta antes de guardar")
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-4xl">
        <DialogHeader>
          <DialogTitle>{consultationToEdit ? "Editar consulta odontol�gica" : "Nueva consulta odontol�gica"}</DialogTitle>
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
                placeholder="Buscar por nombre, tel�fono o c�dula"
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
              <Textarea {...register("chiefComplaint")} rows={3} placeholder="Qu� trae hoy al paciente" />
            </div>
            <div className="space-y-1.5">
              <Label>Hallazgos cl�nicos</Label>
              <Textarea {...register("findings")} rows={3} placeholder="Qu� encontraste en la consulta" />
            </div>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Procedimientos realizados</Label>
              <Textarea {...register("procedures")} rows={3} placeholder="Qu� hiciste en esta consulta" />
            </div>
            <div className="space-y-1.5">
              <Label>Indicaciones / plan siguiente</Label>
              <Textarea {...register("recommendations")} rows={3} placeholder="Qu� sigue o qué qued� indicado" />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label>Notas adicionales</Label>
            <Textarea {...register("notes")} rows={3} placeholder="Observaciones libres de la consulta" />
          </div>

          <DentalOdontogramField
            records={odontogram}
            onChange={setOdontogram}
            title="Odontograma de esta consulta"
            description="Trabaja sobre el mapa actual del paciente. Al guardar la consulta, este odontograma se actualiza en la ficha."
          />

          <div className="space-y-4 rounded-xl border p-4">
            <label className="flex items-center gap-3">
              <Checkbox checked={includeTreatment} onCheckedChange={(checked) => setIncludeTreatment(checked === true)} />
              <div>
                <p className="text-sm font-semibold">Incluye tratamiento</p>
                <p className="text-xs text-muted-foreground">
                  Si en esta consulta se indic� o realiz� un tratamiento, pod�s registrarlo ac� mismo.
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
                        <SelectValue placeholder="Seleccionar del cat�logo" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="__manual__">No est� en el cat�logo</SelectItem>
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
                      placeholder={treatmentPlanId ? "Nombre tomado del cat�logo o editable" : "Ej: Restauraci�n resina"}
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
                      Si lo marc�s, el pago se crea como pagado. Si no, igualmente se genera en Pagos pero queda pendiente.
                    </p>
                  </div>
                </label>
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

