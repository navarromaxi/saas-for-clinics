"use client"

import { AsyncForm } from "@/components/shared/async-form"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { z } from "zod"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Button } from "@/components/shared/async-button"
import { Textarea } from "@/components/ui/textarea"
import { Checkbox } from "@/components/ui/checkbox"
import { useClinic } from "@/lib/store"

const daysOfWeek = [
  { id: "lunes", label: "Lunes" },
  { id: "martes", label: "Martes" },
  { id: "miercoles", label: "Miercoles" },
  { id: "jueves", label: "Jueves" },
  { id: "viernes", label: "Viernes" },
  { id: "sabado", label: "Sabado" },
]

const waitingListSchema = z.object({
  patientId: z.string().optional(),
  contactName: z.string().optional(),
  contactPhone: z.string().optional(),
  reason: z.string().min(1, "Ingrese el motivo"),
  priority: z.enum(["alta", "media", "baja"], {
    required_error: "Seleccione la prioridad",
  }),
  preferredDays: z.array(z.string()).min(1, "Seleccione al menos un dia"),
  preferredTime: z.string().min(1, "Ingrese el horario preferido"),
  notes: z.string(),
}).superRefine((data, ctx) => {
  const hasPatient = Boolean(data.patientId?.trim())
  const hasContactName = Boolean(data.contactName?.trim())

  if (!hasPatient && !hasContactName) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["contactName"],
      message: "Selecciona un paciente o ingresa un nombre de contacto",
    })
  }
})

type WaitingListFormData = z.infer<typeof waitingListSchema>

interface WaitingListFormProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onSubmit: (data: WaitingListFormData) => void | Promise<void>
}

export function WaitingListForm({ open, onOpenChange, onSubmit }: WaitingListFormProps) {
  const { patients } = useClinic()

  const form = useForm<WaitingListFormData>({
    resolver: zodResolver(waitingListSchema),
    defaultValues: {
      patientId: "",
      contactName: "",
      contactPhone: "",
      reason: "",
      priority: "media",
      preferredDays: [],
      preferredTime: "",
      notes: "",
    },
  })

  const handleSubmit = async (data: WaitingListFormData) => {
    await onSubmit({
      ...data,
      patientId: data.patientId?.trim() || undefined,
      contactName: data.contactName?.trim() || undefined,
      contactPhone: data.contactPhone?.trim() || undefined,
    })
    form.reset()
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[500px]">
        <DialogHeader>
          <DialogTitle>Agregar a lista de espera</DialogTitle>
        </DialogHeader>
        <Form {...form}>
          <AsyncForm onSubmit={form.handleSubmit(handleSubmit)} className="flex flex-col gap-4">
            <FormField
              control={form.control}
              name="patientId"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Paciente</FormLabel>
                  <Select onValueChange={field.onChange} value={field.value ?? ""}>
                    <FormControl>
                      <SelectTrigger>
                        <SelectValue placeholder="Seleccionar paciente" />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {patients.map((p) => (
                        <SelectItem key={p.id} value={p.id}>
                          {p.firstName} {p.lastName}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />

            <div className="rounded-md border border-dashed p-3">
              <p className="text-xs font-medium text-muted-foreground">O cargar solo contacto nuevo</p>
              <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                <FormField
                  control={form.control}
                  name="contactName"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Nombre del contacto</FormLabel>
                      <FormControl>
                        <Input placeholder="Ej: Juan Perez" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="contactPhone"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Telefono</FormLabel>
                      <FormControl>
                        <Input placeholder="Ej: 099 123 456" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
            </div>

            <FormField
              control={form.control}
              name="reason"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Motivo</FormLabel>
                  <FormControl>
                    <Textarea rows={2} placeholder="Motivo por el que se agrega a la lista de espera..." {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <div className="grid grid-cols-2 gap-4">
              <FormField
                control={form.control}
                name="priority"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Prioridad</FormLabel>
                    <Select onValueChange={field.onChange} defaultValue={field.value}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value="alta">Alta</SelectItem>
                        <SelectItem value="media">Media</SelectItem>
                        <SelectItem value="baja">Baja</SelectItem>
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="preferredTime"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Horario preferido</FormLabel>
                    <FormControl>
                      <Input placeholder="Ej: 08:00 - 12:00" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <FormField
              control={form.control}
              name="preferredDays"
              render={() => (
                <FormItem>
                  <FormLabel>Dias preferidos</FormLabel>
                  <div className="grid grid-cols-3 gap-3">
                    {daysOfWeek.map((day) => (
                      <FormField
                        key={day.id}
                        control={form.control}
                        name="preferredDays"
                        render={({ field }) => (
                          <FormItem className="flex items-center gap-2">
                            <FormControl>
                              <Checkbox
                                checked={field.value?.includes(day.id)}
                                onCheckedChange={(checked) => {
                                  return checked
                                    ? field.onChange([...field.value, day.id])
                                    : field.onChange(field.value?.filter((v: string) => v !== day.id))
                                }}
                              />
                            </FormControl>
                            <FormLabel className="cursor-pointer text-sm font-normal">
                              {day.label}
                            </FormLabel>
                          </FormItem>
                        )}
                      />
                    ))}
                  </div>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="notes"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Notas</FormLabel>
                  <FormControl>
                    <Textarea rows={2} placeholder="Notas adicionales..." {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                Cancelar
              </Button>
              <Button type="submit">Agregar a lista</Button>
            </div>
          </AsyncForm>
        </Form>
      </DialogContent>
    </Dialog>
  )
}
