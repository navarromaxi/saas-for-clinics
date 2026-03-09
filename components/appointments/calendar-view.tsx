"use client"

import { useState } from "react"
import { ChevronLeft, ChevronRight, Plus } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { StatusBadge } from "@/components/shared/status-badge"
import { useClinic } from "@/lib/store"
import {
  format,
  addDays,
  startOfWeek,
  addWeeks,
  subWeeks,
  isSameDay,
  parseISO,
  startOfMonth,
  endOfMonth,
  eachDayOfInterval,
  getDay,
  addMonths,
  subMonths,
} from "date-fns"
import { es } from "date-fns/locale"
import type { Appointment } from "@/lib/types"

interface CalendarViewProps {
  branchId?: string
  onSelectSlot?: (date: string, time: string) => void
  onSelectAppointment?: (appointment: Appointment) => void
}

const statusColors: Record<string, string> = {
  programado: "bg-primary/10 border-primary/30 text-primary",
  realizado: "bg-emerald-50 border-emerald-200 text-emerald-700",
  cancelado: "bg-rose-50 border-rose-200 text-rose-600 line-through",
  no_asistio: "bg-gray-50 border-gray-200 text-gray-500",
}

const dayKeys = ["domingo", "lunes", "martes", "miercoles", "jueves", "viernes", "sabado"] as const

export function CalendarView({ branchId, onSelectSlot, onSelectAppointment }: CalendarViewProps) {
  const { appointments, patients, branches } = useClinic()
  const [currentDate, setCurrentDate] = useState(new Date())
  const [view, setView] = useState<"week" | "month">("week")

  const weekStart = startOfWeek(currentDate, { weekStartsOn: 1 })
  const weekDays = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i))

  const monthStart = startOfMonth(currentDate)
  const monthEnd = endOfMonth(currentDate)
  const monthDays = eachDayOfInterval({ start: monthStart, end: monthEnd })
  const startPadding = (getDay(monthStart) + 6) % 7
  const selectedBranch = branches.find((branch) => branch.id === branchId)

  const weekAppointments = appointments.filter((appointment) => {
    if (branchId && appointment.branchId !== branchId) return false
    return weekDays.some((day) => appointment.date === format(day, "yyyy-MM-dd"))
  })

  const toHour = (time: string) => {
    const [hour] = time.split(":")
    const parsed = Number(hour)
    return Number.isNaN(parsed) ? 0 : parsed
  }

  const scheduleStartHour = selectedBranch
    ? weekDays
        .map((day) => {
          const dayName = dayKeys[getDay(day)]
          const schedule = selectedBranch.schedule[dayName]
          if (!schedule?.enabled) return Number.POSITIVE_INFINITY
          return toHour(schedule.start)
        })
        .reduce((min, hour) => Math.min(min, hour), Number.POSITIVE_INFINITY)
    : Number.POSITIVE_INFINITY

  const scheduleEndHour = selectedBranch
    ? weekDays
        .map((day) => {
          const dayName = dayKeys[getDay(day)]
          const schedule = selectedBranch.schedule[dayName]
          if (!schedule?.enabled) return Number.NEGATIVE_INFINITY
          return toHour(schedule.end)
        })
        .reduce((max, hour) => Math.max(max, hour), Number.NEGATIVE_INFINITY)
    : Number.NEGATIVE_INFINITY

  const appointmentStartHour = weekAppointments.length > 0
    ? Math.min(...weekAppointments.map((appointment) => toHour(appointment.startTime)))
    : Number.POSITIVE_INFINITY
  const appointmentEndHour = weekAppointments.length > 0
    ? Math.max(...weekAppointments.map((appointment) => toHour(appointment.endTime)))
    : Number.NEGATIVE_INFINITY

  const visibleStartHour = Math.max(
    6,
    Math.min(8, scheduleStartHour, appointmentStartHour),
  )
  const visibleEndHour = Math.min(
    23,
    Math.max(20, scheduleEndHour, appointmentEndHour),
  )

  const hours = Array.from(
    { length: Math.max(visibleEndHour - visibleStartHour + 1, 1) },
    (_, index) => `${String(visibleStartHour + index).padStart(2, "0")}:00`,
  )

  const getPatientName = (patientId: string) => {
    const patient = patients.find((p) => p.id === patientId)
    return patient ? `${patient.firstName} ${patient.lastName}` : "Paciente"
  }

  const getAppointmentsForDate = (date: Date) => {
    const dateStr = format(date, "yyyy-MM-dd")
    return appointments
      .filter((a) => a.date === dateStr && (!branchId || a.branchId === branchId))
      .sort((a, b) => a.startTime.localeCompare(b.startTime))
  }

  return (
    <div className="flex flex-col gap-4">
      {/* Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="icon"
            onClick={() => setCurrentDate(view === "week" ? subWeeks(currentDate, 1) : subMonths(currentDate, 1))}
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <h2 className="text-lg font-semibold min-w-[180px] text-center">
            {view === "week"
              ? `${format(weekStart, "d MMM", { locale: es })} - ${format(addDays(weekStart, 6), "d MMM yyyy", { locale: es })}`
              : format(currentDate, "MMMM yyyy", { locale: es })
            }
          </h2>
          <Button
            variant="outline"
            size="icon"
            onClick={() => setCurrentDate(view === "week" ? addWeeks(currentDate, 1) : addMonths(currentDate, 1))}
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
          <Button variant="outline" size="sm" onClick={() => setCurrentDate(new Date())}>
            Hoy
          </Button>
        </div>
        <div className="flex items-center gap-1 rounded-lg border p-0.5">
          <Button
            variant={view === "week" ? "default" : "ghost"}
            size="sm"
            onClick={() => setView("week")}
          >
            Semana
          </Button>
          <Button
            variant={view === "month" ? "default" : "ghost"}
            size="sm"
            onClick={() => setView("month")}
          >
            Mes
          </Button>
        </div>
      </div>

      {/* Weekly View */}
      {view === "week" && (
        <div className="overflow-auto rounded-lg border">
          <div className="min-w-[700px]">
            {/* Header */}
            <div className="grid grid-cols-[60px_repeat(7,1fr)] border-b bg-muted/50">
              <div className="p-2" />
              {weekDays.map((day) => (
                <div
                  key={day.toISOString()}
                  className={`p-2 text-center ${
                    isSameDay(day, new Date())
                      ? "bg-primary/5"
                      : ""
                  }`}
                >
                  <p className="text-xs text-muted-foreground">{format(day, "EEE", { locale: es })}</p>
                  <p className={`text-sm font-semibold ${
                    isSameDay(day, new Date()) ? "text-primary" : "text-foreground"
                  }`}>
                    {format(day, "d")}
                  </p>
                </div>
              ))}
            </div>
            {/* Time Grid */}
            {hours.map((hour) => (
              <div key={hour} className="grid grid-cols-[60px_repeat(7,1fr)] border-b last:border-b-0">
                <div className="p-2 text-xs text-muted-foreground text-right pr-3 pt-1">{hour}</div>
                {weekDays.map((day) => {
                  const dateStr = format(day, "yyyy-MM-dd")
                  const dayAppts = appointments.filter(
                    (a) => a.date === dateStr && (!branchId || a.branchId === branchId) && a.startTime.startsWith(hour.split(":")[0])
                  )
                  return (
                    <div
                      key={`${dateStr}-${hour}`}
                      className="relative h-[52px] border-l p-0.5 cursor-pointer hover:bg-muted/30 transition-colors"
                      onClick={() => !dayAppts.length && onSelectSlot?.(dateStr, hour)}
                    >
                      <div className="pointer-events-none absolute inset-0.5 overflow-hidden">
                        {dayAppts.slice(0, 2).map((apt, index) => (
                          <button
                            key={apt.id}
                            onClick={(e) => {
                              e.stopPropagation()
                              onSelectAppointment?.(apt)
                            }}
                            title={apt.professionalName ? `Profesional: ${apt.professionalName}` : undefined}
                            className={`pointer-events-auto absolute left-0 right-0 rounded-md border px-1.5 py-0.5 text-left text-[10px] leading-tight ${statusColors[apt.status]}`}
                            style={{ top: `${index * 23}px` }}
                          >
                            <p className="font-medium truncate">{getPatientName(apt.patientId)}</p>
                            <p className="truncate opacity-70">{apt.startTime}-{apt.endTime}</p>
                          </button>
                        ))}
                        {dayAppts.length > 2 ? (
                          <span className="absolute bottom-0 right-0 rounded bg-muted px-1 text-[10px] text-muted-foreground">
                            +{dayAppts.length - 2}
                          </span>
                        ) : null}
                      </div>
                    </div>
                  )
                })}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Monthly View */}
      {view === "month" && (
        <div className="rounded-lg border">
          <div className="grid grid-cols-7 border-b bg-muted/50">
            {["Lun", "Mar", "Mie", "Jue", "Vie", "Sab", "Dom"].map((d) => (
              <div key={d} className="p-2 text-center text-xs font-medium text-muted-foreground">{d}</div>
            ))}
          </div>
          <div className="grid grid-cols-7">
            {Array.from({ length: startPadding }).map((_, i) => (
              <div key={`pad-${i}`} className="min-h-[80px] border-b border-r p-1.5" />
            ))}
            {monthDays.map((day) => {
              const dayAppts = getAppointmentsForDate(day)
              const isToday = isSameDay(day, new Date())
              return (
                <div
                  key={day.toISOString()}
                  className={`min-h-[80px] border-b border-r p-1.5 ${isToday ? "bg-primary/5" : ""}`}
                >
                  <p className={`text-xs font-medium mb-1 ${
                    isToday ? "text-primary font-bold" : "text-foreground"
                  }`}>
                    {format(day, "d")}
                  </p>
                  <div className="flex flex-col gap-0.5">
                    {dayAppts.slice(0, 3).map((apt) => (
                      <button
                        key={apt.id}
                        onClick={() => onSelectAppointment?.(apt)}
                        className={`rounded px-1 py-0.5 text-[10px] truncate text-left ${statusColors[apt.status]}`}
                        title={apt.professionalName ? `Profesional: ${apt.professionalName}` : undefined}
                      >
                        {apt.startTime} {getPatientName(apt.patientId).split(" ")[0]}
                      </button>
                    ))}
                    {dayAppts.length > 3 && (
                      <span className="text-[10px] text-muted-foreground pl-1">+{dayAppts.length - 3} mas</span>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}
