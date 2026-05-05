"use client"

import { useEffect, useMemo, useState } from "react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { z } from "zod"
import { isValid, parseISO } from "date-fns"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { ConfirmDialog } from "@/components/shared/confirm-dialog"
import { ProfessionalNameField } from "@/components/professionals/professional-name-field"
import { useClinic } from "@/lib/store"
import type { Appointment } from "@/lib/types"
import { toast } from "sonner"

const toMinutes = (value: string) => {
  const [hour, minute] = value.split(":").map(Number)
  return hour * 60 + minute
}

const addMinutesToTime = (value: string, minutesToAdd: number) => {
  if (!value) return ""
  const [hour, minute] = value.split(":").map(Number)
  if (Number.isNaN(hour) || Number.isNaN(minute)) return ""
  const total = hour * 60 + minute + minutesToAdd
  const normalized = ((total % 1440) + 1440) % 1440
  const newHour = Math.floor(normalized / 60).toString().padStart(2, "0")
  const newMinute = (normalized % 60).toString().padStart(2, "0")
  return `${newHour}:${newMinute}`
}

const dayKeys = ["domingo", "lunes", "martes", "miercoles", "jueves", "viernes", "sabado"] as const

const appointmentSchema = z.object({
  branchId: z.string().min(1, "Selecciona una sucursal"),
  patientId: z.string(),
  bookingSource: z.enum(["manual", "online"]),
  requesterFirstName: z.string(),
  requesterLastName: z.string(),
  requesterPhone: z.string(),
  professionalName: z.string(),
  date: z.string().min(1, "La fecha es requerida"),
  startTime: z.string().min(1, "La hora de inicio es requerida"),
  endTime: z.string().min(1, "La hora de fin es requerida"),
  type: z.string().min(1, "El tipo es requerido"),
  status: z.enum(["programado", "pendiente_confirmacion", "realizado", "cancelado", "no_asistio"]),
  notes: z.string(),
}).superRefine((data, ctx) => {
  const date = parseISO(data.date)
  if (!isValid(date)) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["date"],
      message: "La fecha ingresada no es valida",
    })
  }

  if (toMinutes(data.endTime) <= toMinutes(data.startTime)) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["endTime"],
      message: "La hora de fin debe ser mayor a la hora de inicio",
    })
  }

  if (data.bookingSource === "manual" && !data.patientId) {
    if (!data.requesterFirstName.trim()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["requesterFirstName"],
        message: "Ingresa el nombre",
      })
    }
    if (!data.requesterLastName.trim()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["requesterLastName"],
        message: "Ingresa el apellido",
      })
    }
  }

  if (data.bookingSource === "online" && !data.patientId) {
    if (!data.requesterPhone.trim()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["requesterPhone"],
        message: "Ingresa el celular de contacto",
      })
    }
  }
})

type AppointmentFormData = z.infer<typeof appointmentSchema>

interface AppointmentFormProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  appointment?: Appointment
  defaultDate?: string
  defaultTime?: string
  currentBranchId?: string
  onSubmit: (data: AppointmentFormData) => void | Promise<void>
  onDelete?: () => void | Promise<void>
}

export function AppointmentForm({
  open,
  onOpenChange,
  appointment,
  defaultDate,
  defaultTime,
  currentBranchId,
  onSubmit,
  onDelete,
}: AppointmentFormProps) {
  const { patients, branches, sessionTypes } = useClinic()
  const [scheduleWarningOpen, setScheduleWarningOpen] = useState(false)
  const [pendingData, setPendingData] = useState<AppointmentFormData | null>(null)
  const [scheduleWarningMessage, setScheduleWarningMessage] = useState("")
  const activeBranches = useMemo(() => branches.filter((branch) => branch.isActive), [branches])
  const activePatients = useMemo(() => patients.filter((p) => p.status === "activo"), [patients])
  const [patientSearch, setPatientSearch] = useState("")
  const selectableBranches = useMemo(
    () => (appointment
      ? Array.from(new Map([...activeBranches, ...branches.filter((branch) => branch.id === appointment.branchId)].map((branch) => [branch.id, branch])).values())
      : activeBranches),
    [activeBranches, appointment, branches],
  )
  const defaultBranchId = selectableBranches[0]?.id ?? ""
  const selectablePatients = useMemo(
    () => (appointment
      ? Array.from(new Map([...activePatients, ...patients.filter((p) => p.id === appointment.patientId)].map((p) => [p.id, p])).values())
      : activePatients),
    [activePatients, appointment, patients],
  )
  const activeSessionTypes = useMemo(
    () => sessionTypes.filter((item) => item.isActive).sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name)),
    [sessionTypes],
  )
  const selectableSessionTypes = useMemo(
    () => (appointment
      ? Array.from(new Map([...activeSessionTypes, ...sessionTypes.filter((item) => item.name === appointment.type)].map((item) => [item.name, item])).values())
      : activeSessionTypes),
    [activeSessionTypes, appointment, sessionTypes],
  )
  const sessionTypeOptions = selectableSessionTypes.length > 0
    ? selectableSessionTypes
    : [{ id: "stype-fallback", clinicId: "", name: "Sesion de tratamiento", isActive: true, sortOrder: 1 }]
  const defaultSessionType = sessionTypeOptions[0]?.name ?? "Sesion de tratamiento"
  const filteredPatients = useMemo(() => {
    const query = patientSearch.trim().toLowerCase()
    if (!query) return selectablePatients

    return selectablePatients.filter((patient) => {
      const fullName = `${patient.firstName} ${patient.lastName}`.toLowerCase()
      return (
        fullName.includes(query) ||
        patient.cedula.toLowerCase().includes(query) ||
        patient.phone.toLowerCase().includes(query)
      )
    })
  }, [patientSearch, selectablePatients])

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<AppointmentFormData>({
    resolver: zodResolver(appointmentSchema),
    defaultValues: {
      branchId: appointment?.branchId ?? currentBranchId ?? defaultBranchId,
      patientId: appointment?.patientId ?? "",
      bookingSource: appointment?.bookingSource ?? "manual",
      requesterFirstName: appointment?.requesterFirstName ?? "",
      requesterLastName: appointment?.requesterLastName ?? "",
      requesterPhone: appointment?.requesterPhone ?? "",
      professionalName: appointment?.professionalName ?? "",
      date: appointment?.date ?? defaultDate ?? "",
      startTime: appointment?.startTime ?? defaultTime ?? "",
      endTime: appointment?.endTime ?? "",
      type: appointment?.type ?? defaultSessionType,
      status: appointment?.status ?? "programado",
      notes: appointment?.notes ?? "",
    },
  })

  const getScheduleWarning = (data: AppointmentFormData) => {
    const branch = selectableBranches.find((item) => item.id === data.branchId)
    if (!branch) return null

    const date = parseISO(data.date)
    if (!isValid(date)) return null

    const dayKey = dayKeys[date.getDay()]
    const daySchedule = branch.schedule[dayKey]
    if (!daySchedule) return null

    if (!daySchedule.enabled) {
      return `${branch.name} esta cerrada los ${dayKey}.`
    }

    const appointmentStart = toMinutes(data.startTime)
    const appointmentEnd = toMinutes(data.endTime)
    const branchStart = toMinutes(daySchedule.start)
    const branchEnd = toMinutes(daySchedule.end)

    if (appointmentStart < branchStart || appointmentEnd > branchEnd) {
      return `El turno queda fuera del horario de atencion de ${branch.name} (${daySchedule.start} a ${daySchedule.end}).`
    }

    return null
  }

  const submitAppointment = async (data: AppointmentFormData) => {
    await onSubmit({
      ...data,
      professionalName: data.professionalName.trim(),
    })
    reset()
    setPendingData(null)
    setScheduleWarningMessage("")
    onOpenChange(false)
  }

  const handleFormSubmit = async (data: AppointmentFormData) => {
    const warning = getScheduleWarning(data)
    if (warning) {
      setPendingData(data)
      setScheduleWarningMessage(warning)
      setScheduleWarningOpen(true)
      return
    }

    await submitAppointment(data)
  }

  const handleFormError = () => {
    toast.error("Corrige los campos obligatorios del turno")
  }

  const patientId = watch("patientId")
  const bookingSource = watch("bookingSource")
  const status = watch("status")
  const startTime = watch("startTime")
  const isOnlineRequest = bookingSource === "online"
  const isGuestAppointment = !patientId

  useEffect(() => {
    if (!open) return

    reset({
      branchId: appointment?.branchId ?? currentBranchId ?? defaultBranchId,
      patientId: appointment?.patientId ?? "",
      bookingSource: appointment?.bookingSource ?? "manual",
      requesterFirstName: appointment?.requesterFirstName ?? "",
      requesterLastName: appointment?.requesterLastName ?? "",
      requesterPhone: appointment?.requesterPhone ?? "",
      professionalName: appointment?.professionalName ?? "",
      date: appointment?.date ?? defaultDate ?? "",
      startTime: appointment?.startTime ?? defaultTime ?? "",
      endTime: appointment?.endTime ?? (appointment?.startTime ?? defaultTime ? addMinutesToTime(appointment?.startTime ?? defaultTime ?? "", 60) : ""),
      type: appointment?.type ?? defaultSessionType,
      status: appointment?.status ?? "programado",
      notes: appointment?.notes ?? "",
    })
    setPatientSearch("")
  }, [appointment, currentBranchId, defaultBranchId, defaultDate, defaultSessionType, defaultTime, open, reset])

  useEffect(() => {
    if (!open) {
      setScheduleWarningOpen(false)
      setPendingData(null)
      setScheduleWarningMessage("")
    }
  }, [open])

  useEffect(() => {
    if (!startTime) {
      setValue("endTime", "", { shouldDirty: true, shouldValidate: true })
      return
    }
    setValue("endTime", addMinutesToTime(startTime, 60), { shouldDirty: true, shouldValidate: true })
  }, [setValue, startTime])

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="sm:max-w-md max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{appointment ? "Editar turno" : "Nuevo turno"}</DialogTitle>
            <DialogDescription>
              {appointment
                ? "Actualiza la información del turno y su sincronización con agenda."
                : "Completa los datos para registrar un nuevo turno en la agenda."}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmit(handleFormSubmit, handleFormError)} className="flex flex-col gap-4">
          <input type="hidden" {...register("bookingSource")} />
          <div className="flex flex-col gap-1.5">
            <Label>Sucursal *</Label>
            <Select value={watch("branchId")} onValueChange={(value) => setValue("branchId", value, { shouldDirty: true, shouldValidate: true })}>
              <SelectTrigger>
                <SelectValue placeholder="Seleccionar sucursal" />
              </SelectTrigger>
              <SelectContent>
                {selectableBranches.map((branch) => (
                  <SelectItem key={branch.id} value={branch.id}>
                    {branch.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {errors.branchId && <p className="text-xs text-destructive">{errors.branchId.message}</p>}
          </div>

          <div className="flex flex-col gap-1.5">
            <Label>Paciente</Label>
            <Input
              value={patientSearch}
              onChange={(event) => setPatientSearch(event.target.value)}
              placeholder="Buscar por nombre, cédula o celular"
              className="mb-2"
            />
            <Select
              value={patientId || "__guest__"}
              onValueChange={(v) => setValue("patientId", v === "__guest__" ? "" : v, { shouldDirty: true, shouldValidate: true })}
            >
              <SelectTrigger>
                <SelectValue placeholder="Seleccionar paciente" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="__guest__">No es paciente</SelectItem>
                {filteredPatients.map((p) => (
                  <SelectItem key={p.id} value={p.id}>
                    {p.firstName} {p.lastName} - {p.cedula}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {errors.patientId && <p className="text-xs text-destructive">{errors.patientId.message}</p>}
            <p className="text-xs text-muted-foreground">
              Si todavía no está registrado, podés agendarlo igual con nombre y apellido.
            </p>
            {filteredPatients.length === 0 ? (
              <p className="text-xs text-muted-foreground">No hay pacientes que coincidan con la búsqueda.</p>
            ) : null}
          </div>

          {isGuestAppointment ? (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="flex flex-col gap-1.5">
                <Label>Nombre</Label>
                <Input {...register("requesterFirstName")} />
                {errors.requesterFirstName && <p className="text-xs text-destructive">{errors.requesterFirstName.message}</p>}
              </div>
              <div className="flex flex-col gap-1.5">
                <Label>Apellido</Label>
                <Input {...register("requesterLastName")} />
                {errors.requesterLastName && <p className="text-xs text-destructive">{errors.requesterLastName.message}</p>}
              </div>
              <div className="flex flex-col gap-1.5 sm:col-span-2">
                <Label>{isOnlineRequest ? "Celular de contacto" : "Celular de contacto (opcional)"}</Label>
                <Input {...register("requesterPhone")} />
                {errors.requesterPhone && <p className="text-xs text-destructive">{errors.requesterPhone.message}</p>}
              </div>
            </div>
          ) : null}

          <ProfessionalNameField
            value={watch("professionalName")}
            onChange={(value) => setValue("professionalName", value, { shouldDirty: true, shouldValidate: true })}
            inputId="professionalName"
            label="Profesional que atiende"
            placeholder="Ej: Lic. Juan Perez"
          />

          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1.5">
              <Label>Fecha *</Label>
              <Input type="date" {...register("date")} />
              {errors.date && <p className="text-xs text-destructive">{errors.date.message}</p>}
            </div>
            <div className="flex flex-col gap-1.5">
              <Label>Tipo</Label>
              <Select value={watch("type")} onValueChange={(v) => setValue("type", v, { shouldDirty: true, shouldValidate: true })}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {sessionTypeOptions.map((sessionType) => (
                    <SelectItem key={sessionType.id} value={sessionType.name}>
                      {sessionType.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1.5">
              <Label>Hora inicio *</Label>
              <Input type="time" {...register("startTime")} />
              {errors.startTime && <p className="text-xs text-destructive">{errors.startTime.message}</p>}
            </div>
            <div className="flex flex-col gap-1.5">
              <Label>Hora fin</Label>
              <Input type="time" {...register("endTime")} />
              {errors.endTime && <p className="text-xs text-destructive">{errors.endTime.message}</p>}
            </div>
          </div>

          {appointment && (
            <div className="flex flex-col gap-1.5">
              <Label>Estado</Label>
              <Select value={status} onValueChange={(v) => setValue("status", v as AppointmentFormData["status"])}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="programado">Programado</SelectItem>
                  <SelectItem value="pendiente_confirmacion">Pendiente de confirmacion</SelectItem>
                  <SelectItem value="realizado">Realizado</SelectItem>
                  <SelectItem value="cancelado">Cancelado</SelectItem>
                  <SelectItem value="no_asistio">No asistio</SelectItem>
                </SelectContent>
              </Select>
            </div>
          )}

          <div className="flex flex-col gap-1.5">
            <Label>Notas</Label>
            <Textarea {...register("notes")} rows={2} placeholder="Notas sobre el turno..." />
          </div>

          {appointment?.reservationReceipt ? (
            <div className="rounded-lg border bg-muted/20 p-3">
              <p className="text-sm font-medium">Comprobante de reserva</p>
              <p className="mt-1 text-xs text-muted-foreground">
                Seña declarada: ${appointment.reservationDepositAmount ?? 0}
              </p>
              <a
                href={appointment.reservationReceipt.url}
                target="_blank"
                rel="noreferrer"
                className="mt-2 inline-block text-sm font-medium text-primary underline-offset-4 hover:underline"
              >
                Ver comprobante
              </a>
              {appointment.reservationReceipt.type === "image" ? (
                <img
                  src={appointment.reservationReceipt.url}
                  alt={appointment.reservationReceipt.name}
                  className="mt-3 max-h-48 rounded-md border object-contain"
                />
              ) : null}
            </div>
          ) : null}

            <div className="sticky bottom-0 z-10 flex justify-end gap-2 border-t bg-background/95 py-3 backdrop-blur supports-[backdrop-filter]:bg-background/80">
              {appointment && onDelete && (
                <Button type="button" variant="destructive" onClick={() => void onDelete?.()} disabled={isSubmitting}>
                  Eliminar turno
                </Button>
              )}
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={isSubmitting}>
                Cancelar
              </Button>
              <Button type="submit" disabled={isSubmitting}>
                {isSubmitting ? "Guardando..." : appointment ? "Guardar" : "Crear turno"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
      <ConfirmDialog
        open={scheduleWarningOpen}
        onOpenChange={setScheduleWarningOpen}
        title="Turno fuera de horario"
        description={`${scheduleWarningMessage} Puedes guardarlo igual si quieres continuar.`}
        confirmLabel="Guardar igual"
        cancelLabel="Volver"
        onConfirm={() => {
            if (pendingData) void submitAppointment(pendingData)
          }}
        />
    </>
  )
}
