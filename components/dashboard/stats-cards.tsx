"use client"

import { Users, CalendarDays, ClipboardList } from "lucide-react"
import { Card, CardContent } from "@/components/ui/card"
import { useClinic } from "@/lib/store"
import { endOfWeek, format, parseISO, startOfWeek } from "date-fns"

export function StatsCards() {
  const { appointments, sessions } = useClinic()

  const today = format(new Date(), "yyyy-MM-dd")
  const currentMonth = format(new Date(), "yyyy-MM")
  const weekStart = startOfWeek(new Date(), { weekStartsOn: 1 })
  const weekEnd = endOfWeek(new Date(), { weekStartsOn: 1 })

  const todayAppointments = appointments.filter((a) => a.date === today).length
  const monthSessions = sessions.filter((s) => s.date.startsWith(currentMonth)).length
  const weeklyPatients = new Set(
    sessions
      .filter((session) => {
        const date = parseISO(session.date)
        return date >= weekStart && date <= weekEnd
      })
      .map((session) => session.patientId),
  ).size

  const stats = [
    { label: "Pacientes atendidos esta semana", value: weeklyPatients, icon: Users, color: "bg-primary/10 text-primary" },
    { label: "Turnos hoy", value: todayAppointments, icon: CalendarDays, color: "bg-sky-50 text-sky-600" },
    { label: "Sesiones del mes", value: monthSessions, icon: ClipboardList, color: "bg-amber-50 text-amber-600" },
  ]

  return (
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
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  )
}
