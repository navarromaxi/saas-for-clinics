"use client"

import { useEffect, useMemo, useState } from "react"
import { ClipboardList, Search, X } from "lucide-react"
import { DataLoadState } from "@/components/shared/data-load-state"
import { ClinicProvider, useClinic } from "@/lib/store"
import { getSupabaseClient } from "@/lib/supabase/client"

type Assignment = { patient_id: string; routine_id: string }

function RoomMode({ clinicId }: { clinicId: string }) {
  const { clinic, patients, routines, exercises, authReady, dataReady, dataError, retryDataLoad, isAuthenticated } = useClinic()
  const [assignments, setAssignments] = useState<Assignment[]>([])
  const [search, setSearch] = useState("")
  const [openIds, setOpenIds] = useState<string[]>([])
  const [activeId, setActiveId] = useState("")

  useEffect(() => {
    if (!dataReady || clinic.id !== clinicId) return
    const supabase = getSupabaseClient() as any
    void supabase.from("patient_routine_assignments").select("patient_id, routine_id").eq("clinic_id", clinicId).then(({ data }: { data: Assignment[] | null }) => setAssignments(data ?? []))
  }, [clinic.id, clinicId, dataReady])

  const available = useMemo(() => assignments.map((assignment) => {
    const patient = patients.find((item) => item.id === assignment.patient_id)
    const routine = routines.find((item) => item.id === assignment.routine_id)
    return patient && routine && patient.status === "activo" ? { id: patient.id, patient, routine } : null
  }).filter(Boolean) as Array<{ id: string; patient: typeof patients[number]; routine: typeof routines[number] }>, [assignments, patients, routines])
  const filtered = available.filter((item) => `${item.patient.firstName} ${item.patient.lastName} ${item.patient.cedula} ${item.routine.name}`.toLocaleLowerCase("es-UY").includes(search.toLocaleLowerCase("es-UY")))
  const opened = openIds.map((id) => available.find((item) => item.id === id)).filter(Boolean) as typeof available
  const active = opened.find((item) => item.id === activeId) ?? opened[0]
  const openRoutine = (id: string) => { setOpenIds((current) => current.includes(id) ? current : [...current, id]); setActiveId(id) }
  const closeRoutine = (id: string) => { setOpenIds((current) => current.filter((item) => item !== id)); if (activeId === id) setActiveId(openIds.filter((item) => item !== id).at(-1) ?? "") }

  if (dataError) return <DataLoadState error={dataError} onRetry={retryDataLoad} />
  if (!authReady || (isAuthenticated && !dataReady)) return <main className="grid min-h-screen place-items-center bg-slate-50"><p className="text-slate-600">Abriendo modo sala...</p></main>
  if (!isAuthenticated || clinic.id !== clinicId) return <main className="grid min-h-screen place-items-center bg-slate-50 p-6"><p className="rounded-2xl border bg-white p-6 text-center font-medium">Iniciá sesión en esta clínica para abrir el modo sala.</p></main>
  return <main className="min-h-screen bg-slate-50 p-4 sm:p-6"><div className="mx-auto max-w-7xl space-y-5"><header className="flex flex-col gap-3 rounded-2xl bg-emerald-900 p-5 text-white sm:flex-row sm:items-center sm:justify-between"><div><p className="text-xs font-bold uppercase tracking-[0.2em] text-emerald-200">Rehabilitación</p><h1 className="mt-1 text-3xl font-black">Modo sala</h1><p className="mt-1 text-sm text-emerald-100">Abrí varias rutinas y alterná entre ellas con las pestañas.</p></div><button type="button" onClick={() => window.close()} className="rounded-xl border border-white/30 px-4 py-2 text-sm font-bold hover:bg-white/10">Cerrar sala</button></header><div className="grid gap-5 lg:grid-cols-[340px_1fr]"><aside className="h-fit rounded-2xl border bg-white p-4 shadow-sm"><p className="font-bold">Rutinas asignadas</p><p className="mb-4 text-sm text-slate-500">{available.length} pacientes con rutina activa</p><div className="relative"><Search className="absolute left-3 top-3 h-4 w-4 text-slate-400" /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Buscar paciente o rutina" className="h-10 w-full rounded-lg border pl-9 pr-3 text-sm outline-none focus:border-emerald-700" /></div><div className="mt-3 overflow-hidden rounded-xl border">{filtered.length ? filtered.map((item) => <div key={item.id} className="flex items-center gap-2 border-b p-3 last:border-b-0"><div className="min-w-0 flex-1"><p className="truncate font-semibold">{item.patient.firstName} {item.patient.lastName}</p><p className="truncate text-sm text-slate-500">{item.routine.name}</p></div><button type="button" onClick={() => openRoutine(item.id)} className="rounded-lg border px-3 py-1.5 text-sm font-bold hover:bg-emerald-50">{openIds.includes(item.id) ? "Abierta" : "Abrir"}</button></div>) : <p className="p-4 text-center text-sm text-slate-500">No hay rutinas para esa búsqueda.</p>}</div></aside><section className="min-w-0"><div className="flex min-h-11 items-end gap-1 overflow-x-auto border-b">{opened.map((item) => <button type="button" key={item.id} onClick={() => setActiveId(item.id)} className={`flex shrink-0 items-center gap-2 rounded-t-xl border border-b-0 px-3 py-2 text-sm font-bold ${active?.id === item.id ? "bg-white text-slate-950" : "bg-slate-200 text-slate-600"}`}>{item.patient.firstName} {item.patient.lastName}<span role="button" tabIndex={0} onClick={(event) => { event.stopPropagation(); closeRoutine(item.id) }} className="rounded hover:bg-slate-200"><X className="h-3.5 w-3.5" /></span></button>)}</div>{active ? <article className="rounded-b-2xl border border-t-0 bg-white shadow-sm"><header className="border-b p-5"><p className="font-bold text-emerald-800">{active.patient.firstName} {active.patient.lastName}</p><h2 className="mt-1 text-2xl font-black">{active.routine.name}</h2>{active.routine.description && <p className="mt-2 text-slate-600">{active.routine.description}</p>}{active.routine.goal && <p className="mt-2 text-sm text-slate-500">Objetivo: {active.routine.goal}</p>}</header><div className="p-5"><p className="mb-3 font-bold">Ejercicios de la rutina</p><div className="overflow-x-auto rounded-xl border"><table className="w-full min-w-[650px] text-sm"><thead className="bg-slate-900 text-left text-xs uppercase tracking-wider text-slate-300"><tr><th className="px-4 py-3">#</th><th className="px-4 py-3">Ejercicio</th><th className="px-4 py-3">Indicación</th><th className="px-4 py-3">Video</th></tr></thead><tbody className="divide-y">{active.routine.exerciseItems.map((item, index) => { const exercise = exercises.find((entry) => entry.id === item.exerciseId); return <tr key={`${item.exerciseId}-${index}`}><td className="px-4 py-3 font-bold">{index + 1}</td><td className="px-4 py-3 font-semibold">{exercise?.name ?? "Ejercicio"}</td><td className="px-4 py-3 text-slate-600">{item.prescription ?? "-"}</td><td className="px-4 py-3">{item.videoUrl ? <a className="font-semibold text-emerald-800 hover:underline" href={item.videoUrl} target="_blank" rel="noreferrer">Ver video</a> : "-"}</td></tr> })}</tbody></table></div></div></article> : <div className="grid min-h-80 place-items-center rounded-2xl border border-dashed bg-white p-8 text-center text-slate-500"><div><ClipboardList className="mx-auto h-9 w-9" /><p className="mt-3 font-semibold">Elegí una rutina para abrirla.</p></div></div>}</section></div></div></main>
}

export default function ClinicRoomAdminPage({ params }: { params: Promise<{ clinicId: string }> }) {
  const [clinicId, setClinicId] = useState("")
  useEffect(() => { void params.then(({ clinicId: id }) => setClinicId(id)) }, [params])
  if (!clinicId) return null
  return <ClinicProvider><RoomMode clinicId={clinicId} /></ClinicProvider>
}
