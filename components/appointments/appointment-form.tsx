"use client"

import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { z } from "zod"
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
import type { Appointment } from "@/lib/types"

const appointmentSchema = z.object({
  patientId: z.string().min(1, "Selecciona un paciente"),
  date: z.string().min(1, "La fecha es requerida"),
  startTime: z.string().min(1, "La hora de inicio es requerida"),
  endTime: z.string().min(1, "La hora de fin es requerida"),
  type: z.string().min(1, "El tipo es requerido"),
  status: z.enum(["programado", "realizado", "cancelado", "no_asistio"]),
  notes: z.string(),
})

type AppointmentFormData = z.infer<typeof appointmentSchema>

interface AppointmentFormProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  appointment?: Appointment
  defaultDate?: string
  defaultTime?: string
  onSubmit: (data: AppointmentFormData) => void
}

export function AppointmentForm({
  open,
  onOpenChange,
  appointment,
  defaultDate,
  defaultTime,
  onSubmit,
}: AppointmentFormProps) {
  const { patients } = useClinic()
  const activePatients = patients.filter((p) => p.status === "activo")

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    reset,
    formState: { errors },
  } = useForm<AppointmentFormData>({
    resolver: zodResolver(appointmentSchema),
    defaultValues: {
      patientId: appointment?.patientId ?? "",
      date: appointment?.date ?? defaultDate ?? "",
      startTime: appointment?.startTime ?? defaultTime ?? "",
      endTime: appointment?.endTime ?? "",
      type: appointment?.type ?? "Sesion de tratamiento",
      status: appointment?.status ?? "programado",
      notes: appointment?.notes ?? "",
    },
  })

  const handleFormSubmit = (data: AppointmentFormData) => {
    onSubmit(data)
    reset()
    onOpenChange(false)
  }

  const patientId = watch("patientId")
  const status = watch("status")

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{appointment ? "Editar turno" : "Nuevo turno"}</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit(handleFormSubmit)} className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <Label>Paciente *</Label>
            <Select value={patientId} onValueChange={(v) => setValue("patientId", v)}>
              <SelectTrigger>
                <SelectValue placeholder="Seleccionar paciente" />
              </SelectTrigger>
              <SelectContent>
                {activePatients.map((p) => (
                  <SelectItem key={p.id} value={p.id}>
                    {p.firstName} {p.lastName} - {p.cedula}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {errors.patientId && <p className="text-xs text-destructive">{errors.patientId.message}</p>}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1.5">
              <Label>Fecha *</Label>
              <Input type="date" {...register("date")} />
              {errors.date && <p className="text-xs text-destructive">{errors.date.message}</p>}
            </div>
            <div className="flex flex-col gap-1.5">
              <Label>Tipo</Label>
              <Select value={watch("type")} onValueChange={(v) => setValue("type", v)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="Sesion de tratamiento">Sesion de tratamiento</SelectItem>
                  <SelectItem value="Evaluacion inicial">Evaluacion inicial</SelectItem>
                  <SelectItem value="Control">Control</SelectItem>
                  <SelectItem value="Alta">Alta</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1.5">
              <Label>Hora inicio *</Label>
              <Input type="time" {...register("startTime")} />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label>Hora fin *</Label>
              <Input type="time" {...register("endTime")} />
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

          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button>
            <Button type="submit">{appointment ? "Guardar" : "Crear turno"}</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}
