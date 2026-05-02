"use client"

import { useState, type ChangeEvent } from "react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { z } from "zod"
import { differenceInYears, isValid, parseISO } from "date-fns"
import { Paperclip, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { toast } from "sonner"
import type { Attachment, Patient } from "@/lib/types"
import { filesToAttachments } from "@/lib/attachments"
import { useClinic } from "@/lib/store"
import { isSupabaseConfigured } from "@/lib/supabase/client"
import { deleteDocumentFromStorage, uploadFilesToStorage } from "@/lib/supabase/storage"

const patientSchema = z.object({
  cedula: z.string().min(6, "La cedula debe tener al menos 6 digitos"),
  firstName: z.string().min(1, "El nombre es requerido"),
  lastName: z.string().min(1, "El apellido es requerido"),
  email: z.string().email("Email invalido").or(z.literal("")),
  phone: z.string().min(6, "El telefono debe tener al menos 6 digitos"),
  dateOfBirth: z.string().min(1, "La fecha de nacimiento es requerida"),
  gender: z.enum(["masculino", "femenino", "otro"]),
  address: z.string(),
  occupation: z.string(),
  emergencyContactName: z.string(),
  emergencyContactPhone: z.string(),
  emergencyContactRelationship: z.string(),
  medicalHistory: z.string(),
  allergies: z.string(),
  contraindications: z.string(),
  currentMedications: z.string(),
  diagnosis: z.string(),
  referredBy: z.string(),
  notes: z.string(),
  dentalChiefComplaint: z.string(),
  dentalLastVisitDate: z.string(),
  dentalHygieneLevel: z.enum(["buena", "regular", "deficiente"]).optional().or(z.literal("")),
  dentalOdontogramSummary: z.string(),
  dentalTreatmentPlan: z.string(),
  dentalObservations: z.string(),
  status: z.enum(["activo", "inactivo", "alta"]),
}).superRefine((data, ctx) => {
  const dob = parseISO(data.dateOfBirth)
  if (!isValid(dob)) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["dateOfBirth"],
      message: "La fecha de nacimiento no es valida",
    })
    return
  }

  const age = differenceInYears(new Date(), dob)
  if (age < 0) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["dateOfBirth"],
      message: "La fecha de nacimiento no puede ser futura",
    })
  }
  if (age > 120) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["dateOfBirth"],
      message: "Verifica la fecha de nacimiento ingresada",
    })
  }
})

type PatientFormValues = z.infer<typeof patientSchema>
type PatientFormData = Omit<PatientFormValues, "dentalHygieneLevel"> & {
  dentalHygieneLevel?: Patient["dentalHygieneLevel"]
  attachments: Attachment[]
}

interface PatientFormProps {
  patient?: Patient
  onSubmit: (data: PatientFormData) => void
  onCancel: () => void
  isLoading?: boolean
}

export function PatientForm({ patient, onSubmit, onCancel, isLoading }: PatientFormProps) {
  const { clinic } = useClinic()
  const isDentalClinic = clinic.clinicType === "dental"
  const supabaseEnabled = isSupabaseConfigured()
  const [attachments, setAttachments] = useState<Attachment[]>(patient?.attachments ?? [])
  const [uploadingDocs, setUploadingDocs] = useState(false)

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<PatientFormValues>({
    resolver: zodResolver(patientSchema),
    defaultValues: {
      cedula: patient?.cedula ?? "",
      firstName: patient?.firstName ?? "",
      lastName: patient?.lastName ?? "",
      email: patient?.email ?? "",
      phone: patient?.phone ?? "",
      dateOfBirth: patient?.dateOfBirth ?? "",
      gender: patient?.gender ?? "masculino",
      address: patient?.address ?? "",
      occupation: patient?.occupation ?? "",
      emergencyContactName: patient?.emergencyContact?.name ?? "",
      emergencyContactPhone: patient?.emergencyContact?.phone ?? "",
      emergencyContactRelationship: patient?.emergencyContact?.relationship ?? "",
      medicalHistory: patient?.medicalHistory ?? "",
      allergies: patient?.allergies ?? "",
      contraindications: patient?.contraindications ?? "",
      currentMedications: patient?.currentMedications ?? "",
      diagnosis: patient?.diagnosis ?? "",
      referredBy: patient?.referredBy ?? "",
      notes: patient?.notes ?? "",
      dentalChiefComplaint: patient?.dentalChiefComplaint ?? "",
      dentalLastVisitDate: patient?.dentalLastVisitDate ?? "",
      dentalHygieneLevel: patient?.dentalHygieneLevel ?? "",
      dentalOdontogramSummary: patient?.dentalOdontogramSummary ?? "",
      dentalTreatmentPlan: patient?.dentalTreatmentPlan ?? "",
      dentalObservations: patient?.dentalObservations ?? "",
      status: patient?.status ?? "activo",
    },
  })

  const gender = watch("gender")
  const status = watch("status")

  const handleFilesSelected = async (event: ChangeEvent<HTMLInputElement>) => {
    try {
      setUploadingDocs(true)
      const newAttachments = supabaseEnabled
        ? await uploadFilesToStorage(event.target.files, clinic.id, "patients", "pat-att")
        : await filesToAttachments(event.target.files, "pat-att")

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

  const handleFormSubmit = (data: PatientFormValues) => {
    onSubmit({
      ...data,
      dentalHygieneLevel: data.dentalHygieneLevel || undefined,
      attachments,
    })
  }

  const handleFormError = () => {
    toast.error("Revisa los campos obligatorios y vuelve a intentar")
  }

  return (
    <form onSubmit={handleSubmit(handleFormSubmit, handleFormError)} className="flex flex-col gap-6">
      <Card>
        <CardHeader><CardTitle className="text-base">Datos personales</CardTitle></CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="cedula">Cédula *</Label>
            <Input id="cedula" {...register("cedula")} placeholder="XX.XXX.XXX" />
            {errors.cedula && <p className="text-xs text-destructive">{errors.cedula.message}</p>}
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="firstName">Nombre *</Label>
            <Input id="firstName" {...register("firstName")} />
            {errors.firstName && <p className="text-xs text-destructive">{errors.firstName.message}</p>}
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="lastName">Apellido *</Label>
            <Input id="lastName" {...register("lastName")} />
            {errors.lastName && <p className="text-xs text-destructive">{errors.lastName.message}</p>}
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="email">Email</Label>
            <Input id="email" type="email" {...register("email")} />
            {errors.email && <p className="text-xs text-destructive">{errors.email.message}</p>}
          </div>
          <div className="flex flex-col gap-1.5 sm:col-span-2">
            <Label htmlFor="address">Domicilio</Label>
            <Input id="address" {...register("address")} />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="phone">Telefono *</Label>
            <Input id="phone" {...register("phone")} />
            {errors.phone && <p className="text-xs text-destructive">{errors.phone.message}</p>}
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="dateOfBirth">Fecha de nacimiento *</Label>
            <Input id="dateOfBirth" type="date" {...register("dateOfBirth")} />
            {errors.dateOfBirth && <p className="text-xs text-destructive">{errors.dateOfBirth.message}</p>}
          </div>
          <div className="flex flex-col gap-1.5">
            <Label>Genero</Label>
            <Select value={gender} onValueChange={(v) => setValue("gender", v as PatientFormValues["gender"])}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="masculino">Masculino</SelectItem>
                <SelectItem value="femenino">Femenino</SelectItem>
                <SelectItem value="otro">Otro</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label>Estado</Label>
            <Select value={status} onValueChange={(v) => setValue("status", v as PatientFormValues["status"])}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="activo">Activo</SelectItem>
                <SelectItem value="inactivo">Inactivo</SelectItem>
                <SelectItem value="alta">Alta</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="occupation">Ocupacion</Label>
            <Input id="occupation" {...register("occupation")} />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="referredBy">Derivado por</Label>
            <Input id="referredBy" {...register("referredBy")} />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle className="text-base">Contacto de emergencia</CardTitle></CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-3">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="emergencyContactName">Nombre</Label>
            <Input id="emergencyContactName" {...register("emergencyContactName")} />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="emergencyContactPhone">Telefono</Label>
            <Input id="emergencyContactPhone" {...register("emergencyContactPhone")} />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="emergencyContactRelationship">Relacion</Label>
            <Input id="emergencyContactRelationship" {...register("emergencyContactRelationship")} />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle className="text-base">Informacion clinica</CardTitle></CardHeader>
        <CardContent className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="diagnosis">Diagnostico</Label>
            <Input id="diagnosis" {...register("diagnosis")} />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="medicalHistory">Antecedentes medicos</Label>
            <Textarea id="medicalHistory" {...register("medicalHistory")} rows={3} />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="allergies">Alergias</Label>
              <Input id="allergies" {...register("allergies")} />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="contraindications">Contraindicaciones</Label>
              <Input id="contraindications" {...register("contraindications")} />
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="currentMedications">Medicacion actual</Label>
              <Input id="currentMedications" {...register("currentMedications")} />
            </div>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="notes">Notas adicionales</Label>
            <Textarea id="notes" {...register("notes")} rows={2} />
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor="patientDocuments">Cargar documentos (opcional)</Label>
            <Input
              id="patientDocuments"
              type="file"
              accept=".pdf,image/*"
              multiple
              disabled={uploadingDocs}
              onChange={handleFilesSelected}
            />
            <p className="text-xs text-muted-foreground">
              {uploadingDocs ? "Subiendo documentos..." : "Puedes subir imagenes o archivos PDF."}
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
        </CardContent>
      </Card>

      {isDentalClinic ? (
        <Card>
          <CardHeader><CardTitle className="text-base">Ficha odontologica inicial</CardTitle></CardHeader>
          <CardContent className="flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="dentalChiefComplaint">Motivo principal de consulta</Label>
              <Input id="dentalChiefComplaint" {...register("dentalChiefComplaint")} placeholder="Ej: dolor en molar superior derecho" />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="dentalLastVisitDate">Ultima visita odontologica</Label>
                <Input id="dentalLastVisitDate" type="date" {...register("dentalLastVisitDate")} />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label>Higiene oral</Label>
                <Select
                  value={watch("dentalHygieneLevel") || ""}
                  onValueChange={(value) => setValue("dentalHygieneLevel", value as PatientFormValues["dentalHygieneLevel"])}
                >
                  <SelectTrigger><SelectValue placeholder="Seleccionar nivel" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="buena">Buena</SelectItem>
                    <SelectItem value="regular">Regular</SelectItem>
                    <SelectItem value="deficiente">Deficiente</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="dentalOdontogramSummary">Resumen de odontograma</Label>
              <Textarea id="dentalOdontogramSummary" {...register("dentalOdontogramSummary")} rows={3} placeholder="Piezas tratadas, caries detectadas, ausencias, implantes, etc." />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="dentalTreatmentPlan">Plan de tratamiento sugerido</Label>
              <Textarea id="dentalTreatmentPlan" {...register("dentalTreatmentPlan")} rows={3} placeholder="Ej: limpieza, restauracion 1.6, control en 30 dias." />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="dentalObservations">Observaciones odontologicas</Label>
              <Textarea id="dentalObservations" {...register("dentalObservations")} rows={3} placeholder="Observaciones clínicas iniciales del caso." />
            </div>
          </CardContent>
        </Card>
      ) : null}

      <div className="sticky bottom-0 z-10 flex justify-end gap-3 border-t bg-background/95 py-3 backdrop-blur supports-[backdrop-filter]:bg-background/80">
        <Button type="button" variant="outline" onClick={onCancel} disabled={isSubmitting || isLoading}>Cancelar</Button>
        <Button type="submit" disabled={isSubmitting || isLoading}>
          {isSubmitting || isLoading ? "Guardando..." : patient ? "Guardar cambios" : "Crear paciente"}
        </Button>
      </div>
    </form>
  )
}

export type { PatientFormData }
