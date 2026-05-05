"use client"

import { useEffect, useMemo, useState, type ChangeEvent } from "react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { z } from "zod"
import { isValid, parseISO } from "date-fns"
import { Paperclip, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { useClinic } from "@/lib/store"
import { format } from "date-fns"
import { toast } from "sonner"
import type { Attachment } from "@/lib/types"
import { filesToAttachments } from "@/lib/attachments"
import { isSupabaseConfigured } from "@/lib/supabase/client"
import { deleteDocumentFromStorage, uploadFilesToStorage } from "@/lib/supabase/storage"
import { SessionMeasurementsField } from "@/components/sessions/session-measurements-field"
import { ProfessionalNameField } from "@/components/professionals/professional-name-field"
import type { SessionMeasurement } from "@/lib/types"
import { getPackageUsage, isPackagePayment } from "@/lib/payment-packages"

const sessionSchema = z.object({
  branchId: z.string().min(1, "Selecciona una sucursal"),
  patientId: z.string().min(1, "Selecciona un paciente"),
  professionalName: z.string(),
  exerciseCategoryId: z.string().optional(),
  exerciseSubcategoryId: z.string().optional(),
  date: z.string().min(1, "La fecha es requerida"),
  duration: z.coerce.number().min(15, "La duracion minima es 15 minutos").max(240, "La duracion maxima es 240 minutos"),
  type: z.string().min(1, "El tipo es requerido"),
  objectives: z.string(),
  techniques: z.string(),
  evolution: z.string(),
  notes: z.string(),
  templateUsed: z.string().optional(),
}).superRefine((data, ctx) => {
  const date = parseISO(data.date)
  if (!isValid(date)) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["date"],
      message: "La fecha ingresada no es valida",
    })
  }

  if (data.exerciseSubcategoryId && !data.exerciseCategoryId) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["exerciseCategoryId"],
      message: "Selecciona una categoria antes de elegir una subcategoria",
    })
  }
})

type SessionFormValues = z.infer<typeof sessionSchema>
type SessionFormData = SessionFormValues & {
  attachments: Attachment[]
  measurements: SessionMeasurement[]
  packagePaymentId?: string
}

interface SessionFormProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onSubmit: (data: SessionFormData) => void
}

const truncatePackageLabel = (value: string, maxLength = 36) =>
  value.length > maxLength ? `${value.slice(0, maxLength - 1)}...` : value

export function SessionForm({ open, onOpenChange, onSubmit }: SessionFormProps) {
  const { patients, templates, clinic, payments, branches, sessionTypes, exerciseCategories, exerciseSubcategories } = useClinic()
  const supabaseEnabled = isSupabaseConfigured()
  const activeBranches = branches.filter((branch) => branch.isActive)
  const activePatients = patients.filter((p) => p.status === "activo")
  const activeSessionTypes = useMemo(
    () => sessionTypes.filter((item) => item.isActive).sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name)),
    [sessionTypes],
  )
  const sessionTypeOptions = activeSessionTypes.length > 0
    ? activeSessionTypes
    : [{ id: "stype-fallback", clinicId: "", name: "Sesion de tratamiento", isActive: true, sortOrder: 1 }]
  const defaultSessionType = sessionTypeOptions[0]?.name ?? "Sesion de tratamiento"
  const [attachments, setAttachments] = useState<Attachment[]>([])
  const [measurements, setMeasurements] = useState<SessionMeasurement[]>([])
  const [patientSearch, setPatientSearch] = useState("")
  const [packagePaymentId, setPackagePaymentId] = useState("none")
  const [packageSearch, setPackageSearch] = useState("")
  const [uploadingDocs, setUploadingDocs] = useState(false)

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<SessionFormValues>({
    resolver: zodResolver(sessionSchema),
    defaultValues: {
      branchId: activeBranches[0]?.id ?? "",
      patientId: "",
      professionalName: "",
      exerciseCategoryId: "",
      exerciseSubcategoryId: "",
      date: format(new Date(), "yyyy-MM-dd"),
      duration: 45,
      type: defaultSessionType,
      objectives: "",
      techniques: "",
      evolution: "",
      notes: "",
      templateUsed: "",
    },
  })

  const patientId = watch("patientId")
  const branchId = watch("branchId")
  const templateUsed = watch("templateUsed")
  const sessionType = watch("type")
  const exerciseCategoryId = watch("exerciseCategoryId")
  const exerciseSubcategoryId = watch("exerciseSubcategoryId")
  const patientName = useMemo(() => {
    const patient = patients.find((item) => item.id === patientId)
    return patient ? `${patient.firstName} ${patient.lastName}` : ""
  }, [patientId, patients])

  const filteredPatients = useMemo(() => {
    const query = patientSearch.trim().toLowerCase()
    if (!query) return activePatients

    return activePatients.filter((patient) => {
      const fullName = `${patient.firstName} ${patient.lastName}`.toLowerCase()
      const phone = patient.phone.toLowerCase()
      const cedula = patient.cedula.toLowerCase()
      return fullName.includes(query) || phone.includes(query) || cedula.includes(query)
    })
  }, [activePatients, patientSearch])

  const availablePackagePayments = useMemo(() => {
    if (!patientId) return []

    const query = packageSearch.trim().toLowerCase()

    return payments
      .filter((payment) => {
        if (!isPackagePayment(payment)) return false
        if (payment.status !== "pagado") return false
        const usage = getPackageUsage(payment)
        return usage.remaining > 0
      })
      .filter((payment) => {
        if (!query) return true
        const owner = patients.find((item) => item.id === payment.patientId)
        const ownerName = owner ? `${owner.firstName} ${owner.lastName}`.toLowerCase() : ""
        const accountName = payment.accountName?.toLowerCase() ?? ""
        const description = payment.description?.toLowerCase() ?? ""
        return ownerName.includes(query) || accountName.includes(query) || description.includes(query)
      })
      .sort((a, b) => {
        const aMatchesPatient = a.patientId === patientId || (a.accountName?.toLowerCase() ?? "").includes(patientName.toLowerCase())
        const bMatchesPatient = b.patientId === patientId || (b.accountName?.toLowerCase() ?? "").includes(patientName.toLowerCase())
        if (aMatchesPatient !== bMatchesPatient) return aMatchesPatient ? -1 : 1
        return b.date.localeCompare(a.date)
      })
  }, [packageSearch, patientId, patientName, patients, payments])

  const activeExerciseCategories = useMemo(
    () =>
      exerciseCategories
        .filter((category) => category.isActive)
        .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name)),
    [exerciseCategories],
  )

  const availableExerciseSubcategories = useMemo(() => {
    if (!exerciseCategoryId) return []
    return exerciseSubcategories
      .filter((subcategory) => subcategory.categoryId === exerciseCategoryId && subcategory.isActive)
      .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name))
  }, [exerciseCategoryId, exerciseSubcategories])

  useEffect(() => {
    if (!branchId && activeBranches[0]) {
      setValue("branchId", activeBranches[0].id, { shouldDirty: false, shouldValidate: false })
    }
  }, [activeBranches, branchId, setValue])

  useEffect(() => {
    if (!exerciseSubcategoryId) return
    const isStillValid = availableExerciseSubcategories.some((subcategory) => subcategory.id === exerciseSubcategoryId)
    if (!isStillValid) {
      setValue("exerciseSubcategoryId", "", { shouldDirty: true, shouldValidate: true })
    }
  }, [availableExerciseSubcategories, exerciseSubcategoryId, setValue])

  const handleTemplateChange = (templateId: string) => {
    if (templateId === "none") {
      setValue("templateUsed", "", { shouldDirty: true, shouldValidate: true })
      setValue("techniques", "", { shouldDirty: true })
      setValue("evolution", "", { shouldDirty: true })
      setValue("notes", "", { shouldDirty: true })
      return
    }

    setValue("templateUsed", templateId, { shouldDirty: true, shouldValidate: true })
    if (templateId) {
      const template = templates.find((t) => t.id === templateId)
      if (template) {
        const normalized = template.name.toLowerCase()
        const matchedType =
          sessionTypeOptions.find((item) => item.name.toLowerCase() === normalized)
          ?? sessionTypeOptions.find((item) => normalized.includes(item.name.toLowerCase()))
          ?? sessionTypeOptions[0]
        setValue("objectives", template.objectives, { shouldDirty: true })
        setValue("techniques", "", { shouldDirty: true })
        setValue("evolution", "", { shouldDirty: true })
        setValue("notes", "", { shouldDirty: true })
        if (matchedType) {
          setValue("type", matchedType.name, { shouldDirty: true, shouldValidate: true })
        }
      }
    }
  }

  const handleFilesSelected = async (event: ChangeEvent<HTMLInputElement>) => {
    try {
      setUploadingDocs(true)
      const newAttachments = supabaseEnabled
        ? await uploadFilesToStorage(event.target.files, clinic.id, "sessions", "ses-att")
        : await filesToAttachments(event.target.files, "ses-att")

      if (newAttachments.length === 0) {
        toast.error("Solo se permiten archivos PDF o imagenes")
        return
      }

      setAttachments((prev) => [...prev, ...newAttachments])
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudieron cargar los documentos")
    } finally {
      setUploadingDocs(false)
      event.target.value = ""
    }
  }

  const removeAttachment = async (id: string) => {
    const target = attachments.find((att) => att.id === id)
    setAttachments((prev) => prev.filter((att) => att.id !== id))

    if (supabaseEnabled && target?.storagePath) {
      try {
        await deleteDocumentFromStorage(target.storagePath)
      } catch (error) {
        console.error("No se pudo eliminar el archivo de Storage", error)
      }
    }
  }

  const handleFormSubmit = (data: SessionFormValues) => {
    onSubmit({
      ...data,
      professionalName: data.professionalName.trim(),
      exerciseCategoryId: data.exerciseCategoryId || undefined,
      exerciseSubcategoryId: data.exerciseSubcategoryId || undefined,
      attachments,
      measurements: measurements.filter((measurement) => measurement.joint.trim() && measurement.movement.trim()),
      packagePaymentId: packagePaymentId === "none" ? undefined : packagePaymentId,
    })
    reset()
    setAttachments([])
    setMeasurements([])
    setPatientSearch("")
    setPackagePaymentId("none")
    setPackageSearch("")
    setValue("branchId", activeBranches[0]?.id ?? "")
    onOpenChange(false)
  }

  const handleFormError = () => {
    toast.error("Revisa los campos obligatorios antes de registrar la sesion")
  }

  const handleDialogChange = (nextOpen: boolean) => {
    if (!nextOpen) {
      reset()
      setAttachments([])
      setMeasurements([])
      setPatientSearch("")
      setPackagePaymentId("none")
      setPackageSearch("")
      setValue("branchId", activeBranches[0]?.id ?? "")
    }
    onOpenChange(nextOpen)
  }

  return (
    <Dialog open={open} onOpenChange={handleDialogChange}>
      <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto overflow-x-hidden">
        <DialogHeader>
          <DialogTitle>Nueva sesion</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit(handleFormSubmit, handleFormError)} className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <Label>Sucursal *</Label>
            <Select value={watch("branchId")} onValueChange={(value) => setValue("branchId", value, { shouldDirty: true, shouldValidate: true })}>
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
            {errors.branchId && <p className="text-xs text-destructive">{errors.branchId.message}</p>}
          </div>

          <div className="flex flex-col gap-1.5">
            <Label>Paciente *</Label>
            <Input
              value={patientSearch}
              onChange={(event) => setPatientSearch(event.target.value)}
              placeholder="Buscar por nombre, telefono o cedula"
            />
            <Select value={patientId} onValueChange={(v) => setValue("patientId", v, { shouldDirty: true, shouldValidate: true })}>
              <SelectTrigger>
                <SelectValue placeholder="Seleccionar paciente" />
              </SelectTrigger>
              <SelectContent>
                {filteredPatients.map((p) => (
                  <SelectItem key={p.id} value={p.id}>
                    {p.firstName} {p.lastName} - {p.phone || p.cedula}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {filteredPatients.length === 0 && (
              <p className="text-xs text-muted-foreground">
                No hay pacientes que coincidan con la busqueda.
              </p>
            )}
            {errors.patientId && <p className="text-xs text-destructive">{errors.patientId.message}</p>}
          </div>

          <ProfessionalNameField
            value={watch("professionalName")}
            onChange={(value) => setValue("professionalName", value, { shouldDirty: true, shouldValidate: true })}
            inputId="sessionProfessionalName"
            label="Profesional que atiende"
            placeholder="Ej: Lic. Juan Perez"
          />

          {patientId && (
            <div className="rounded-lg border border-dashed bg-muted/20 p-4">
              <div className="flex flex-col gap-3">
                <div className="flex flex-col gap-1">
                  <Label>Asignar esta sesion a una cuponera (opcional)</Label>
                  <p className="text-xs text-muted-foreground">
                    Puedes elegir una cuponera del mismo paciente o de otra cuenta/institucion con cupos disponibles.
                  </p>
                </div>
                <Input
                  value={packageSearch}
                  onChange={(event) => setPackageSearch(event.target.value)}
                  placeholder="Buscar por paciente, cuenta o descripcion"
                />
                <Select value={packagePaymentId} onValueChange={setPackagePaymentId}>
                  <SelectTrigger>
                    <SelectValue placeholder="Sin cuponera asociada" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Sin cuponera asociada</SelectItem>
                    {availablePackagePayments.map((payment) => {
                      const usage = getPackageUsage(payment)
                      const owner = patients.find((item) => item.id === payment.patientId)
                      const ownerName = owner ? `${owner.firstName} ${owner.lastName}` : "Sin paciente"
                      const label = truncatePackageLabel(payment.accountName?.trim() || ownerName)
                      return (
                        <SelectItem key={payment.id} value={payment.id}>
                          {label} - {usage.remaining} disponibles
                        </SelectItem>
                      )
                    })}
                  </SelectContent>
                </Select>
                {availablePackagePayments.length === 0 && (
                  <p className="text-xs text-muted-foreground">
                    No hay cuponeras pagadas con cupos disponibles para la busqueda actual.
                  </p>
                )}
              </div>
            </div>
          )}

          <div className="grid grid-cols-3 gap-3">
            <div className="flex flex-col gap-1.5">
              <Label>Fecha *</Label>
              <Input type="date" {...register("date")} />
              {errors.date && <p className="text-xs text-destructive">{errors.date.message}</p>}
            </div>
            <div className="flex flex-col gap-1.5">
              <Label>Duracion (min) *</Label>
              <Input type="number" {...register("duration")} />
              {errors.duration && <p className="text-xs text-destructive">{errors.duration.message}</p>}
            </div>
            <div className="flex flex-col gap-1.5">
              <Label>Tipo *</Label>
              <Select value={sessionType} onValueChange={(v) => setValue("type", v, { shouldDirty: true, shouldValidate: true })}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {sessionTypeOptions.map((sessionType) => (
                    <SelectItem key={sessionType.id} value={sessionType.name}>{sessionType.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {errors.type && <p className="text-xs text-destructive">{errors.type.message}</p>}
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <Label>Plantilla (opcional)</Label>
            <Select value={templateUsed || "none"} onValueChange={handleTemplateChange}>
              <SelectTrigger>
                <SelectValue placeholder="Seleccionar plantilla..." />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">Sin plantilla</SelectItem>
                {templates.map((t) => (
                  <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="flex flex-col gap-1.5">
            <Label>Objetivos</Label>
            <Textarea {...register("objectives")} rows={2} placeholder="Objetivos de la sesion..." />
          </div>

          <div className="flex flex-col gap-1.5">
            <Label>Tecnicas aplicadas</Label>
            <Textarea {...register("techniques")} rows={2} placeholder="Tecnicas y procedimientos realizados..." />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label>Categoria</Label>
              <Select
                value={exerciseCategoryId || "none"}
                onValueChange={(value) => {
                  const nextCategoryId = value === "none" ? "" : value
                  setValue("exerciseCategoryId", nextCategoryId, { shouldDirty: true, shouldValidate: true })
                  setValue("exerciseSubcategoryId", "", { shouldDirty: true, shouldValidate: true })
                }}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Seleccionar categoria" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Sin categoria</SelectItem>
                  {activeExerciseCategories.map((category) => (
                    <SelectItem key={category.id} value={category.id}>
                      {category.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {errors.exerciseCategoryId && <p className="text-xs text-destructive">{errors.exerciseCategoryId.message}</p>}
            </div>

            <div className="flex flex-col gap-1.5">
              <Label>Subcategoria</Label>
              <Select
                value={exerciseSubcategoryId || "none"}
                onValueChange={(value) => setValue("exerciseSubcategoryId", value === "none" ? "" : value, { shouldDirty: true, shouldValidate: true })}
                disabled={!exerciseCategoryId}
              >
                <SelectTrigger>
                  <SelectValue placeholder={exerciseCategoryId ? "Seleccionar subcategoria" : "Primero elige categoria"} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Sin subcategoria</SelectItem>
                  {availableExerciseSubcategories.map((subcategory) => (
                    <SelectItem key={subcategory.id} value={subcategory.id}>
                      {subcategory.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <Label>Evolucion</Label>
            <Textarea {...register("evolution")} rows={2} placeholder="Evolucion y resultados observados..." />
          </div>

          <div className="flex flex-col gap-1.5">
            <Label>Notas</Label>
            <Textarea {...register("notes")} rows={2} placeholder="Notas adicionales..." />
          </div>

          <SessionMeasurementsField measurements={measurements} onChange={setMeasurements} />

          <div className="flex flex-col gap-2">
            <Label htmlFor="sessionDocuments">Cargar documentos (opcional)</Label>
            <Input
              id="sessionDocuments"
              type="file"
              accept=".pdf,image/*"
              multiple
              disabled={uploadingDocs}
              onChange={handleFilesSelected}
            />
            <p className="text-xs text-muted-foreground">
              {uploadingDocs ? "Subiendo documentos..." : "Adjunta imagenes o PDF de esta sesion."}
            </p>

            {attachments.length > 0 && (
              <div className="mt-1 flex flex-col gap-2">
                {attachments.map((att) => (
                  <div key={att.id} className="flex items-center justify-between rounded-md border bg-muted/40 px-3 py-2 text-sm">
                    <a
                      href={att.url}
                      target="_blank"
                      rel="noreferrer"
                      className="flex items-center gap-2 text-foreground hover:underline"
                    >
                      <Paperclip className="h-4 w-4 text-muted-foreground" />
                      {att.name}
                    </a>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      onClick={() => void removeAttachment(att.id)}
                    >
                      <X className="h-4 w-4" />
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => handleDialogChange(false)} disabled={isSubmitting}>
              Cancelar
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? "Guardando..." : "Registrar sesion"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}
