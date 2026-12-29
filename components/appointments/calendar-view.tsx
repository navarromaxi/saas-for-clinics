"use client"

import { useMemo, useState } from "react"
import { ChevronLeft, ChevronRight, Search, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { useAppointmentsQuery } from "@/hooks/use-appointments-query"
import { DataLoadState } from "@/components/shared/data-load-state"
import { useClinic } from "@/lib/store"
import {
  format,
  addDays,
  startOfWeek,
  addWeeks,
  subWeeks,
  isSameDay,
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
  pendiente_confirmacion: "bg-amber-50 border-amber-200 text-amber-700",
  realizado: "bg-emerald-50 border-emerald-200 text-emerald-700",
  cancelado: "bg-rose-50 border-rose-200 text-rose-600 line-through",
  no_asistio: "bg-gray-50 border-gray-200 text-gray-500",
}

const dayKeys = ["domingo", "lunes", "martes", "miercoles", "jueves", "viernes", "sabado"] as const
const WEEK_SLOT_BASE_HEIGHT = 72
const WEEK_SLOT_CARD_HEIGHT = 28
const WEEK_SLOT_MAX_VISIBLE_APPOINTMENTS = 4

interface OverflowSlot {
  date: string
  hour: string
}

export function CalendarView({ branchId, onSelectSlot, onSelectAppointment }: CalendarViewProps) {
  const { patients, branches } = useClinic()
  const [currentDate, setCurrentDate] = useState(new Date())
  const [view, setView] = useState<"week" | "month">("week")
  const [overflowSlot, setOverflowSlot] = useState<OverflowSlot | null>(null)
  const [searchQuery, setSearchQuery] = useState("")
  const normalizedSearchQuery = searchQuery.trim().toLowerCase()

  const weekStart = startOfWeek(currentDate, { weekStartsOn: 1 })
  const weekDays = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i))

  const monthStart = startOfMonth(currentDate)
  const monthEnd = endOfMonth(currentDate)
  const monthDays = eachDayOfInterval({ start: monthStart, end: monthEnd })
  const startPadding = (getDay(monthStart) + 6) % 7
  const selectedBranch = branches.find((branch) => branch.id === branchId)
  const { appointments, loading, error, retry } = useAppointmentsQuery({
    from: format(view === "week" ? weekStart : monthStart, "yyyy-MM-dd"),
    to: format(view === "week" ? addDays(weekStart, 6) : monthEnd, "yyyy-MM-dd"),
    branchId,
  })
  const visibleAppointments = useMemo(
    () =>
      appointments.filter((appointment) => {
        if (!normalizedSearchQuery) return true

        const patient = appointment.patientId ? patients.find((item) => item.id === appointment.patientId) : undefined
        const patientName = patient ? `${patient.firstName} ${patient.lastName}`.trim().toLowerCase() : ""
        const guestName = [appointment.requesterFirstName, appointment.requesterLastName].filter(Boolean).join(" ").trim().toLowerCase()
        const professional = appointment.professionalName?.toLowerCase() ?? ""
        const phone = patient?.phone?.toLowerCase() ?? appointment.requesterPhone?.toLowerCase() ?? ""

        return (
          patientName.includes(normalizedSearchQuery) ||
          guestName.includes(normalizedSearchQuery) ||
          professional.includes(normalizedSearchQuery) ||
          phone.includes(normalizedSearchQuery)
        )
      }),
    [appointments, normalizedSearchQuery, patients],
  )

  const weekAppointments = visibleAppointments.filter((appointment) => {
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

  const getPatientName = (appointment: Appointment) => {
    if (appointment.patientId) {
      const patient = patients.find((p) => p.id === appointment.patientId)
      if (patient) {
        return `${patient.firstName} ${patient.lastName}`
      }
    }

    const guestName = [appointment.requesterFirstName, appointment.requesterLastName].filter(Boolean).join(" ").trim()
    return guestName || "Solicitud pendiente"
  }

  const getAppointmentsForDate = (date: Date) => {
    const dateStr = format(date, "yyyy-MM-dd")
    return visibleAppointments
      .filter((a) => a.date === dateStr && (!branchId || a.branchId === branchId))
      .sort((a, b) => a.startTime.localeCompare(b.startTime))
  }

  const getAppointmentsForHour = (dateStr: string, hour: string) => (
    visibleAppointments
      .filter(
        (a) => a.date === dateStr && (!branchId || a.branchId === branchId) && a.startTime.startsWith(hour.split(":")[0])
      )
      .sort((a, b) => a.startTime.localeCompare(b.startTime))
  )

  const getProfessionalLabel = (professionalName?: string) => {
    if (!professionalName) return "Sin prof."
    const parts = professionalName.trim().split(/\s+/).filter(Boolean)
    if (parts.length === 1) return parts[0]
    return `${parts[0]} ${parts[1][0]}.`
  }

  const getHourRowHeight = (hour: string) => {
    const maxAppointments = weekDays.reduce((max, day) => {
      const dateStr = format(day, "yyyy-MM-dd")
      return Math.max(max, getAppointmentsForHour(dateStr, hour).length)
    }, 0)
    const visibleAppointments = Math.min(maxAppointments, WEEK_SLOT_MAX_VISIBLE_APPOINTMENTS)
    const rows = visibleAppointments <= 1 ? 1 : Math.ceil(visibleAppointments / 2)
    return Math.max(WEEK_SLOT_BASE_HEIGHT, rows * WEEK_SLOT_CARD_HEIGHT + 16)
  }

  const overflowAppointments = overflowSlot
    ? getAppointmentsForHour(overflowSlot.date, overflowSlot.hour)
    : []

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
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative min-w-[280px] flex-1 sm:min-w-[340px]">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              placeholder="Buscar turnos por paciente, telefono o profesional"
              className="h-10 rounded-full border-border/70 bg-background pl-9 pr-10 shadow-sm"
            />
            {searchQuery ? (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground transition hover:text-foreground"
              >
                <X className="h-4 w-4" />
                <span className="sr-only">Limpiar busqueda</span>
              </button>
            ) : null}
          </div>
          <div className="flex items-center gap-1 rounded-full border border-border/70 bg-background p-0.5 shadow-sm">
            <Button
              variant={view === "week" ? "default" : "ghost"}
              size="sm"
              className="rounded-full"
              onClick={() => setView("week")}
            >
              Semana
            </Button>
            <Button
              variant={view === "month" ? "default" : "ghost"}
              size="sm"
              className="rounded-full"
              onClick={() => setView("month")}
            >
              Mes
            </Button>
          </div>
        </div>
      </div>

      {normalizedSearchQuery && !loading && !error ? (
        <p className="text-xs text-muted-foreground">
          {visibleAppointments.length} turno{visibleAppointments.length === 1 ? "" : "s"} encontrado{visibleAppointments.length === 1 ? "" : "s"} para &quot;{searchQuery.trim()}&quot;.
        </p>
      ) : null}

      {/* Weekly View */}
      {(loading || error) && <DataLoadState error={error} onRetry={retry} label="Cargando turnos..." />}
      {!loading && !error && view === "week" && (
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
               <div
                 key={hour}
                 className="grid grid-cols-[60px_repeat(7,1fr)] border-b last:border-b-0"
                 style={{ minHeight: `${getHourRowHeight(hour)}px` }}
               >
                 <div className="p-2 text-xs text-muted-foreground text-right pr-3 pt-1">{hour}</div>
                 {weekDays.map((day) => {
                   const dateStr = format(day, "yyyy-MM-dd")
                   const dayAppts = getAppointmentsForHour(dateStr, hour)
                   return (
                     <div
                       key={`${dateStr}-${hour}`}
                       className="relative border-l p-1 cursor-pointer hover:bg-muted/30 transition-colors"
                       onClick={() => !normalizedSearchQuery && !dayAppts.length && onSelectSlot?.(dateStr, hour)}
                     >
                       <div
                         className={`pointer-events-none grid h-full gap-1 overflow-hidden ${dayAppts.length <= 1 ? "grid-cols-1" : "grid-cols-2"}`}
                         style={{ gridAutoRows: `${WEEK_SLOT_CARD_HEIGHT}px` }}
                       >
                         {dayAppts.slice(0, WEEK_SLOT_MAX_VISIBLE_APPOINTMENTS).map((apt) => (
                           <button
                             key={apt.id}
                             onClick={(e) => {
                               e.stopPropagation()
                               onSelectAppointment?.(apt)
                             }}
                             title={apt.professionalName ? `Profesional: ${apt.professionalName}` : undefined}
                             className={`pointer-events-auto flex flex-col justify-center rounded-md border px-1.5 py-1 text-left text-[10px] leading-tight ${statusColors[apt.status]}`}
                             style={{ height: `${WEEK_SLOT_CARD_HEIGHT}px` }}
                           >
                              <p className="font-medium truncate">{getPatientName(apt)}</p>
                              <p className="truncate opacity-70">{apt.startTime} - {getProfessionalLabel(apt.professionalName)}</p>
                           </button>
                         ))}
                          {dayAppts.length > WEEK_SLOT_MAX_VISIBLE_APPOINTMENTS ? (
                            <button
                              type="button"
                              className="pointer-events-auto absolute right-1 bottom-1 rounded border bg-background/95 px-1.5 py-0.5 text-[10px] text-muted-foreground shadow-sm transition-colors hover:bg-muted"
                              onClick={(e) => {
                                e.stopPropagation()
                                setOverflowSlot({ date: dateStr, hour })
                              }}
                            >
                              Ver +{dayAppts.length - WEEK_SLOT_MAX_VISIBLE_APPOINTMENTS}
                            </button>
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
      {!loading && !error && view === "month" && (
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
                        {apt.startTime} {getPatientName(apt).split(" ")[0]}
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

      <Dialog open={Boolean(overflowSlot)} onOpenChange={(open) => !open && setOverflowSlot(null)}>
        <DialogContent className="sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>Turnos del horario</DialogTitle>
            <DialogDescription>
              {overflowSlot
                ? `${format(new Date(`${overflowSlot.date}T00:00:00`), "EEEE d 'de' MMMM", { locale: es })} a las ${overflowSlot.hour}`
                : ""}
            </DialogDescription>
          </DialogHeader>

          <div className="flex max-h-[60vh] flex-col gap-2 overflow-y-auto pr-1">
            {overflowAppointments.map((apt) => (
              <button
                key={apt.id}
                type="button"
                className={`rounded-lg border px-3 py-2 text-left transition-colors hover:bg-muted/40 ${statusColors[apt.status]}`}
                onClick={() => {
                  onSelectAppointment?.(apt)
                  setOverflowSlot(null)
                }}
              >
                <p className="text-sm font-medium">{getPatientName(apt)}</p>
                <p className="text-xs opacity-80">
                  {apt.startTime} - {apt.endTime} · {apt.professionalName || "Sin profesional"}
                </p>
                {apt.type ? <p className="text-xs opacity-70">{apt.type}</p> : null}
              </button>
            ))}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
