"use client"

import { useCallback, useMemo } from "react"
import { format, subDays } from "date-fns"
import { ClipboardCheck, UserRoundCheck, UserX, Users } from "lucide-react"
import { useClinic } from "@/lib/store"
import { fetchPatientCheckInsFromSupabase, type PatientCheckIn } from "@/lib/supabase/attendance"
import { PageHeader } from "@/components/shared/page-header"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { useRemoteQuery } from "@/hooks/use-remote-query"
import { DataLoadState } from "@/components/shared/data-load-state"

  const MetricCard = ({ title, value, icon: Icon, detail }: { title: string; value: string | number; icon: typeof Users; detail: string }) => <Card><CardHeader className="pb-2"><CardTitle className="text-sm text-muted-foreground">{title}</CardTitle></CardHeader><CardContent><div className="flex items-center gap-3"><Icon className="h-7 w-7 text-primary" /><span className="text-3xl font-bold">{value}</span></div><p className="mt-2 text-xs text-muted-foreground">{detail}</p></CardContent></Card>

export default function AsistenciasPage() {
  const { clinic, appointments } = useClinic()
  const from = useMemo(() => subDays(new Date(), 30).toISOString(), [])
  const query = useCallback(() => fetchPatientCheckInsFromSupabase(clinic.id, from), [clinic.id, from])
  const { data, loading, error, retry: load } = useRemoteQuery<PatientCheckIn[]>(JSON.stringify([clinic.id, from]), query)
  const entries = data ?? []
  const todayKey = format(new Date(), "yyyy-MM-dd")
  const todayCount = entries.filter((entry) => entry.checkedInAt.slice(0, 10) === todayKey).length
  const uniquePatients = new Set(entries.map((entry) => entry.patientId)).size
  const sevenDaysAgo = format(subDays(new Date(), 6), "yyyy-MM-dd")
  const checkInsLastWeek = entries.filter((entry) => entry.checkedInAt.slice(0, 10) >= sevenDaysAgo).length
  const appointmentsInPeriod = appointments.filter((appointment) => appointment.date >= from.slice(0, 10) && appointment.status !== "cancelado")
  const checkedAppointmentIds = new Set(entries.map((entry) => entry.appointmentId).filter(Boolean))
  const attendedAppointments = appointmentsInPeriod.filter((appointment) => checkedAppointmentIds.has(appointment.id)).length
  const attendanceRate = appointmentsInPeriod.length ? Math.round((attendedAppointments / appointmentsInPeriod.length) * 100) : 0
  const noShows = appointmentsInPeriod.filter((appointment) => appointment.status === "no_asistio").length
  const byProfessional = Object.entries(entries.reduce<Record<string, number>>((acc, entry) => {
    const name = entry.professionalName || "Sin profesional asignado"
    acc[name] = (acc[name] ?? 0) + 1
    return acc
  }, {})).sort((a, b) => b[1] - a[1])



  if (error) return <DataLoadState error={error} onRetry={load} />

  return <div className="flex flex-col gap-6"><PageHeader title="Asistencias" description="Llegadas registradas desde recepción y kiosco durante los últimos 30 días."><Button variant="outline" onClick={load}>Actualizar</Button></PageHeader><div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"><MetricCard title="Llegadas de hoy" value={todayCount} icon={ClipboardCheck} detail="Registradas hoy" /><MetricCard title="Últimos 7 días" value={checkInsLastWeek} icon={Users} detail="Llegadas acumuladas" /><MetricCard title="Asistencia a turnos" value={`${attendanceRate}%`} icon={UserRoundCheck} detail={`${attendedAppointments} de ${appointmentsInPeriod.length} turnos con llegada`} /><MetricCard title="Ausencias" value={noShows} icon={UserX} detail="Turnos marcados como no asistió" /></div><div className="grid gap-6 xl:grid-cols-[1.4fr_0.8fr]"><Card><CardHeader><CardTitle>Registro reciente</CardTitle></CardHeader><CardContent>{loading ? <p className="text-sm text-muted-foreground">Cargando asistencias...</p> : entries.length === 0 ? <p className="text-sm text-muted-foreground">Todavía no hay llegadas registradas.</p> : <div className="divide-y">{entries.map((entry) => <div className="flex items-center justify-between gap-4 py-3" key={entry.id}><div><p className="font-medium">{entry.patientName}</p><p className="text-sm text-muted-foreground">{entry.appointmentLabel ?? "Llegada sin turno asociado"}{entry.professionalName ? ` · ${entry.professionalName}` : ""}</p></div><time className="text-sm text-muted-foreground">{new Date(entry.checkedInAt).toLocaleString("es-UY", { dateStyle: "short", timeStyle: "short" })}</time></div>)}</div>}</CardContent></Card><Card><CardHeader><CardTitle>Asistencias por profesional</CardTitle></CardHeader><CardContent>{loading ? <p className="text-sm text-muted-foreground">Cargando...</p> : byProfessional.length === 0 ? <p className="text-sm text-muted-foreground">Aún no hay llegadas asociadas a profesionales.</p> : <div className="space-y-4">{byProfessional.map(([name, count]) => <div key={name}><div className="mb-1 flex justify-between gap-3 text-sm"><span className="truncate font-medium">{name}</span><span>{count}</span></div><div className="h-2 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-primary" style={{ width: `${Math.round((count / byProfessional[0][1]) * 100)}%` }} /></div></div>)}</div>}</CardContent></Card></div></div>
}
