"use client"

import Link from "next/link"
import { CalendarDays, ChevronRight, ClipboardCheck, Sparkles, Users } from "lucide-react"
import { format } from "date-fns"
import { useClinic } from "@/lib/store"

export function DashboardHero() {
  const { clinic, appointments, patients } = useClinic()
  const today = format(new Date(), "yyyy-MM-dd")
  const todayAppointments = appointments.filter((item) => item.date === today && item.status !== "cancelado").length
  const pendingAppointments = appointments.filter((item) => item.status === "pendiente_confirmacion").length
  const activePatients = patients.filter((item) => item.status === "activo").length
  const dateLabel = new Intl.DateTimeFormat("es-UY", { weekday: "long", day: "numeric", month: "long" }).format(new Date())

  return <section className="relative overflow-hidden rounded-3xl bg-slate-950 px-6 py-7 text-white shadow-[0_18px_45px_-25px_rgba(15,23,42,0.9)] sm:px-8 sm:py-8">
    <div className="absolute -right-20 -top-20 h-64 w-64 rounded-full bg-teal-400/20 blur-3xl" />
    <div className="absolute -bottom-24 left-[30%] h-48 w-48 rounded-full bg-sky-400/15 blur-3xl" />
    <div className="relative flex flex-col gap-6 xl:flex-row xl:items-end xl:justify-between">
      <div>
        <div className="inline-flex items-center gap-2 rounded-full border border-teal-200/20 bg-teal-300/10 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.16em] text-teal-100"><Sparkles className="h-3.5 w-3.5" /> Vista general</div>
        <h1 className="mt-4 text-3xl font-black tracking-tight sm:text-4xl">Todo bajo control</h1>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-200 sm:text-base">El pulso operativo de <span className="font-semibold text-white">{clinic.name}</span>: agenda, pacientes y atención del día.</p>
        <p className="mt-3 text-xs font-medium capitalize text-teal-100/80">{dateLabel}</p>
      </div>
      <div className="grid gap-3 sm:grid-cols-3 xl:min-w-[480px]">
        <HeroMetric label="Turnos hoy" value={todayAppointments} icon={CalendarDays} />
        <HeroMetric label="Pacientes activos" value={activePatients} icon={Users} />
        <HeroMetric label="Por confirmar" value={pendingAppointments} icon={ClipboardCheck} alert={pendingAppointments > 0} />
      </div>
    </div>
    <div className="relative mt-6 flex flex-wrap gap-2"><HeroLink href="/agenda" label="Ver agenda" /><HeroLink href="/recepcion" label="Abrir recepción" /><HeroLink href="/asistencias" label="Ver asistencias" /></div>
  </section>
}

function HeroMetric({ label, value, icon: Icon, alert = false }: { label: string; value: number; icon: typeof CalendarDays; alert?: boolean }) {
  return <div className={`rounded-2xl border px-4 py-3 backdrop-blur ${alert ? "border-amber-300/35 bg-amber-300/10" : "border-white/10 bg-white/10"}`}><div className="flex items-center justify-between gap-3"><p className="text-xs font-semibold text-slate-200">{label}</p><Icon className={`h-4 w-4 ${alert ? "text-amber-200" : "text-teal-200"}`} /></div><p className="mt-1 text-3xl font-black">{value}</p></div>
}

function HeroLink({ href, label }: { href: string; label: string }) {
  return <Link href={href} className="inline-flex items-center gap-1 rounded-xl border border-white/15 bg-white/10 px-3 py-2 text-sm font-semibold text-white transition hover:bg-white/20">{label}<ChevronRight className="h-4 w-4" /></Link>
}
