"use client"

import { useEffect, useMemo, useState } from "react"
import { Plus } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { PageHeader } from "@/components/shared/page-header"
import { CalendarView } from "@/components/appointments/calendar-view"
import { AppointmentForm } from "@/components/appointments/appointment-form"
import { useClinic } from "@/lib/store"
import { toast } from "sonner"
import type { Appointment } from "@/lib/types"

export default function AgendaPage() {
  const { addAppointment, updateAppointment, deleteAppointment, branches } = useClinic()
  const activeBranches = useMemo(() => branches.filter((branch) => branch.isActive), [branches])
  const [formOpen, setFormOpen] = useState(false)
  const [editingAppointment, setEditingAppointment] = useState<Appointment | undefined>()
  const [defaultDate, setDefaultDate] = useState<string>()
  const [defaultTime, setDefaultTime] = useState<string>()
  const [selectedBranchId, setSelectedBranchId] = useState("")

  useEffect(() => {
    const defaultBranchId = activeBranches[0]?.id
    if (!defaultBranchId) return

    const selectedBranchStillExists = activeBranches.some((branch) => branch.id === selectedBranchId)
    if (!selectedBranchId || !selectedBranchStillExists) {
      setSelectedBranchId(defaultBranchId)
    }
  }, [activeBranches, selectedBranchId])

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
    branchId: string
    patientId: string
    professionalName: string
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

      <div className="flex max-w-sm flex-col gap-1.5">
        <label className="text-sm font-medium">Sucursal</label>
        <Select value={selectedBranchId} onValueChange={setSelectedBranchId}>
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
      </div>

      <CalendarView
        branchId={selectedBranchId}
        onSelectSlot={handleSelectSlot}
        onSelectAppointment={handleSelectAppointment}
      />

      <AppointmentForm
        open={formOpen}
        onOpenChange={setFormOpen}
        appointment={editingAppointment}
        defaultDate={defaultDate}
        defaultTime={defaultTime}
        currentBranchId={editingAppointment?.branchId ?? selectedBranchId}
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
