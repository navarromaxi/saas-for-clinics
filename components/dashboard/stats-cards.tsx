"use client"

import { useMemo, useState } from "react"
import { Users, CalendarDays, ClipboardList } from "lucide-react"
import { Card, CardContent } from "@/components/ui/card"
import { useClinic } from "@/lib/store"
import { endOfWeek, format, parseISO, startOfWeek } from "date-fns"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { getClinicSpecialtyConfig } from "@/lib/clinic-specialties"

export function StatsCards() {
  const { clinic, appointments, sessions, branches, patients } = useClinic()
  const [selectedBranchId, setSelectedBranchId] = useState<string>("all")
  const specialty = getClinicSpecialtyConfig(clinic.clinicType)

  const today = format(new Date(), "yyyy-MM-dd")
  const currentMonth = format(new Date(), "yyyy-MM")
  const weekStart = startOfWeek(new Date(), { weekStartsOn: 1 })
  const weekEnd = endOfWeek(new Date(), { weekStartsOn: 1 })

  const activeBranches = useMemo(
    () => branches.filter((branch) => branch.isActive),
    [branches],
  )

  const branchLabel =
    selectedBranchId === "all"
      ? "Toda la clinica"
      : activeBranches.find((branch) => branch.id === selectedBranchId)?.name ?? "Toda la clinica"

  const branchAppointments = appointments.filter(
    (appointment) =>
      (selectedBranchId === "all" || appointment.branchId === selectedBranchId) &&
      appointment.date === today,
  )

  const branchSessions = sessions.filter(
    (session) =>
      (selectedBranchId === "all" || session.branchId === selectedBranchId) &&
      session.date.startsWith(currentMonth),
  )

  const todayAppointments = branchAppointments.length
  const monthSessions = branchSessions.length
  const monthAppointments = appointments.filter(
    (appointment) =>
      (selectedBranchId === "all" || appointment.branchId === selectedBranchId) &&
      appointment.date.startsWith(currentMonth) &&
      appointment.status !== "cancelado",
  ).length
  const activePatients = patients.filter((patient) => patient.status === "activo").length
  const pendingRequests = appointments.filter(
    (appointment) =>
      (selectedBranchId === "all" || appointment.branchId === selectedBranchId) &&
      appointment.status === "pendiente_confirmacion",
  ).length
  const weeklyPatients = new Set(
    sessions
      .filter((session) => {
        const date = parseISO(session.date)
        return (
          (selectedBranchId === "all" || session.branchId === selectedBranchId) &&
          date >= weekStart &&
          date <= weekEnd
        )
      })
      .map((session) => session.patientId),
  ).size

  const stats = clinic.clinicType === "dental"
    ? [
        { label: "Pacientes activos", value: activePatients, icon: Users, color: "bg-primary/10 text-primary" },
        { label: "Turnos hoy", value: todayAppointments, icon: CalendarDays, color: "bg-sky-50 text-sky-600" },
        { label: "Agenda del mes", value: monthAppointments, icon: ClipboardList, color: "bg-amber-50 text-amber-600" },
        { label: "Solicitudes online pendientes", value: pendingRequests, icon: ClipboardList, color: "bg-rose-50 text-rose-600" },
      ]
    : [
        { label: "Pacientes atendidos esta semana", value: weeklyPatients, icon: Users, color: "bg-primary/10 text-primary" },
        { label: "Turnos hoy", value: todayAppointments, icon: CalendarDays, color: "bg-sky-50 text-sky-600" },
        { label: "Sesiones del mes", value: monthSessions, icon: ClipboardList, color: "bg-amber-50 text-amber-600" },
      ]

  return (
    <div className="space-y-4">
      {activeBranches.length > 1 && (
        <div className="flex justify-end">
          <Select value={selectedBranchId} onValueChange={setSelectedBranchId}>
            <SelectTrigger className="w-[240px]">
              <SelectValue placeholder="Seleccionar sucursal" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{clinic.clinicType === "dental" ? "Toda la clinica dental" : "Toda la clinica"}</SelectItem>
              {activeBranches.map((branch) => (
                <SelectItem key={branch.id} value={branch.id}>
                  {branch.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      )}
      {clinic.clinicType === "dental" ? (
        <p className="text-sm text-muted-foreground">
          Vista inicial para {specialty.label.toLowerCase()}: usamos pacientes, agenda, cobros y solicitudes online mientras armamos los módulos clínicos dentales.
        </p>
      ) : null}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {stats.map((stat) => (
        <Card key={stat.label}>
          <CardContent className="flex items-center gap-4 p-5">
            <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-lg ${stat.color}`}>
              <stat.icon className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm text-muted-foreground">{stat.label}</p>
              <p className="text-2xl font-bold text-foreground">{stat.value}</p>
              <p className="text-xs text-muted-foreground">{branchLabel}</p>
            </div>
          </CardContent>
        </Card>
      ))}
      </div>
    </div>
  )
}
