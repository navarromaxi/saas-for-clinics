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
import { format } from "date-fns"

const sessionSchema = z.object({
  patientId: z.string().min(1, "Selecciona un paciente"),
  date: z.string().min(1, "La fecha es requerida"),
  duration: z.coerce.number().min(1, "La duracion es requerida"),
  type: z.string().min(1, "El tipo es requerido"),
  objectives: z.string(),
  techniques: z.string(),
  evolution: z.string(),
  notes: z.string(),
  templateUsed: z.string().optional(),
})

type SessionFormData = z.infer<typeof sessionSchema>

interface SessionFormProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onSubmit: (data: SessionFormData) => void
}

export function SessionForm({ open, onOpenChange, onSubmit }: SessionFormProps) {
  const { patients, templates } = useClinic()
  const activePatients = patients.filter((p) => p.status === "activo")

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    reset,
    formState: { errors },
  } = useForm<SessionFormData>({
    resolver: zodResolver(sessionSchema),
    defaultValues: {
      patientId: "",
      date: format(new Date(), "yyyy-MM-dd"),
      duration: 45,
      type: "Sesion de tratamiento",
      objectives: "",
      techniques: "",
      evolution: "",
      notes: "",
      templateUsed: "",
    },
  })

  const patientId = watch("patientId")
  const templateUsed = watch("templateUsed")

  const handleTemplateChange = (templateId: string) => {
    if (templateId === "none") {
      setValue("templateUsed", "")
      return
    }

    setValue("templateUsed", templateId)
    if (templateId) {
      const template = templates.find((t) => t.id === templateId)
      if (template) {
        setValue("objectives", template.objectives)
        setValue("techniques", template.techniques)
        setValue("notes", template.notes)
        setValue("type", template.name)
      }
    }
  }

  const handleFormSubmit = (data: SessionFormData) => {
    onSubmit(data)
    reset()
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Nueva sesion</DialogTitle>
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

          <div className="grid grid-cols-3 gap-3">
            <div className="flex flex-col gap-1.5">
              <Label>Fecha *</Label>
              <Input type="date" {...register("date")} />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label>Duracion (min) *</Label>
              <Input type="number" {...register("duration")} />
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

          <div className="flex flex-col gap-1.5">
            <Label>Evolucion</Label>
            <Textarea {...register("evolution")} rows={2} placeholder="Evolucion y resultados observados..." />
          </div>

          <div className="flex flex-col gap-1.5">
            <Label>Notas</Label>
            <Textarea {...register("notes")} rows={2} placeholder="Notas adicionales..." />
          </div>

          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button>
            <Button type="submit">Registrar sesion</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}
