"use client"

import { useState } from "react"
import { Plus } from "lucide-react"
import { Button } from "@/components/ui/button"
import { PageHeader } from "@/components/shared/page-header"
import { CalendarView } from "@/components/appointments/calendar-view"
import { AppointmentForm } from "@/components/appointments/appointment-form"
import { useClinic } from "@/lib/store"
import { toast } from "sonner"
import type { Appointment } from "@/lib/types"

export default function AgendaPage() {
  const { addAppointment, updateAppointment, deleteAppointment } = useClinic()
  const [formOpen, setFormOpen] = useState(false)
  const [editingAppointment, setEditingAppointment] = useState<Appointment | undefined>()
  const [defaultDate, setDefaultDate] = useState<string>()
  const [defaultTime, setDefaultTime] = useState<string>()

  const handleSelectSlot = (date: string, time: string) => {
    setEditingAppointment(undefined)
    setDefaultDate(date)
    setDefaultTime(time)
    setFormOpen(true)
  }

  const handleSelectAppointment = (appointment: Appointment) => {
    setEditingAppointment(appointment)
    setDefaultDate(undefined)
    setDefaultTime(undefined)
    setFormOpen(true)
  }

  const handleSubmit = (data: {
    patientId: string
    date: string
    startTime: string
    endTime: string
    type: string
    status: "programado" | "realizado" | "cancelado" | "no_asistio"
    notes: string
  }) => {
    if (editingAppointment) {
      updateAppointment(editingAppointment.id, data)
      toast.success("Turno actualizado")
    } else {
      addAppointment(data)
      toast.success("Turno creado")
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Agenda" description="Calendario de turnos y citas">
        <Button onClick={() => {
          setEditingAppointment(undefined)
          setDefaultDate(undefined)
          setDefaultTime(undefined)
          setFormOpen(true)
        }}>
          <Plus className="mr-2 h-4 w-4" />
          Nuevo turno
        </Button>
      </PageHeader>

      <CalendarView
        onSelectSlot={handleSelectSlot}
        onSelectAppointment={handleSelectAppointment}
      />

      <AppointmentForm
        open={formOpen}
        onOpenChange={setFormOpen}
        appointment={editingAppointment}
        defaultDate={defaultDate}
        defaultTime={defaultTime}
        onSubmit={handleSubmit}
        onDelete={
          editingAppointment
            ? () => {
                deleteAppointment(editingAppointment.id)
                toast.success("Turno eliminado")
                setFormOpen(false)
                setEditingAppointment(undefined)
              }
            : undefined
        }
      />
    </div>
  )
}
