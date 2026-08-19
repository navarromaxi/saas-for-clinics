"use client"

import { useEffect, useMemo, useState } from "react"
import { ClipboardList, Search, Save, ExternalLink } from "lucide-react"
import { useClinic } from "@/lib/store"
import { assignRoutineToPatientInSupabase, fetchPatientRoutineAssignmentFromSupabase } from "@/lib/supabase/patient-routine-assignments"
import { PageHeader } from "@/components/shared/page-header"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { toast } from "sonner"

export default function SalaPage() {
  const { clinic, patients, routines, exercises } = useClinic()
  const [query, setQuery] = useState("")
  const [patientId, setPatientId] = useState("")
  const [routineId, setRoutineId] = useState("")
  const [notes, setNotes] = useState("")
  const [loadingAssignment, setLoadingAssignment] = useState(false)
  const [saving, setSaving] = useState(false)

  const matches = useMemo(() => {
    const normalized = query.trim().toLocaleLowerCase("es-UY")
    if (normalized.length < 2) return []
    return patients.filter((patient) => patient.status === "activo" && `${patient.firstName} ${patient.lastName} ${patient.cedula}`.toLocaleLowerCase("es-UY").includes(normalized)).slice(0, 8)
  }, [patients, query])
  const patient = patients.find((item) => item.id === patientId)
  const routine = routines.find((item) => item.id === routineId)

  useEffect(() => {
    if (!patientId) return
    setLoadingAssignment(true)
    fetchPatientRoutineAssignmentFromSupabase(patientId)
      .then((assignment) => {
        setRoutineId(assignment?.routine_id ?? "")
        setNotes(assignment?.notes ?? "")
      })
      .catch(() => toast.error("No se pudo cargar la rutina asignada."))
      .finally(() => setLoadingAssignment(false))
  }, [patientId])

  const selectPatient = (id: string) => {
    setPatientId(id)
    setQuery("")
    setRoutineId("")
    setNotes("")
  }

  const save = async () => {
    if (!patientId || !routineId) return
    setSaving(true)
    try {
      await assignRoutineToPatientInSupabase({ clinicId: clinic.id, patientId, routineId, notes })
      toast.success("Rutina asignada para la sala.")
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo guardar la rutina.")
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Gestión de sala" description="Asigná y revisá la rutina terapéutica antes de que el paciente la use en la estación de rehabilitación.">
        <Button asChild variant="outline"><a href={`/sala-admin/${clinic.id}`} target="_blank" rel="noreferrer"><ExternalLink className="mr-2 h-4 w-4" />Abrir modo sala</a></Button>
      </PageHeader>
      <div className="grid gap-6 lg:grid-cols-[380px_1fr]">
        <Card>
          <CardHeader><CardTitle className="flex items-center gap-2"><Search className="h-5 w-5" />Buscar paciente</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Nombre o cédula" />
            {matches.length > 0 && <div className="overflow-hidden rounded-md border">{matches.map((item) => <button key={item.id} type="button" onClick={() => selectPatient(item.id)} className="block w-full border-b px-3 py-3 text-left text-sm last:border-0 hover:bg-muted"><span className="block font-medium">{item.firstName} {item.lastName}</span><span className="text-muted-foreground">CI: {item.cedula}</span></button>)}</div>}
            {patient && <div className="rounded-lg bg-muted p-3"><p className="font-semibold">{patient.firstName} {patient.lastName}</p><p className="text-sm text-muted-foreground">CI: {patient.cedula}</p></div>}
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle className="flex items-center gap-2"><ClipboardList className="h-5 w-5" />Rutina del paciente</CardTitle></CardHeader>
          <CardContent className="space-y-5">
            {!patient ? <p className="text-sm text-muted-foreground">Buscá y seleccioná un paciente para consultar o asignar su rutina.</p> : <>
              <label className="block text-sm font-medium">Rutina activa<select disabled={loadingAssignment} value={routineId} onChange={(event) => setRoutineId(event.target.value)} className="mt-1.5 flex h-10 w-full rounded-md border bg-background px-3 text-sm"><option value="">Seleccionar rutina</option>{routines.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
              <label className="block text-sm font-medium">Indicaciones para la sala<Textarea value={notes} onChange={(event) => setNotes(event.target.value)} className="mt-1.5" rows={3} placeholder="Ej.: supervisar técnica y evitar dolor." /></label>
              <Button onClick={save} disabled={!routineId || saving}><Save className="mr-2 h-4 w-4" />{saving ? "Guardando..." : "Asignar rutina"}</Button>
              {routine && <div className="rounded-lg border"><div className="border-b bg-muted/50 p-4"><p className="font-semibold">{routine.name}</p><p className="text-sm text-muted-foreground">{routine.goal || "Sin objetivo definido"}</p></div><div className="divide-y">{routine.exerciseItems.slice().sort((a, b) => a.order - b.order).map((item, index) => { const exercise = exercises.find((entry) => entry.id === item.exerciseId); return <div key={`${item.exerciseId}-${index}`} className="p-4"><p className="font-medium">{index + 1}. {exercise?.name ?? "Ejercicio"}</p><p className="mt-1 text-sm text-muted-foreground">{item.prescription || exercise?.repetitions || "Sin dosificación"}</p>{exercise?.instructions && <p className="mt-1 text-sm text-muted-foreground">{exercise.instructions}</p>}{(item.videoUrl || exercise?.videoUrl) && <a className="mt-2 inline-flex items-center gap-1 text-sm text-primary hover:underline" href={item.videoUrl || exercise?.videoUrl} target="_blank" rel="noreferrer">Ver video <ExternalLink className="h-3.5 w-3.5" /></a>}</div> })}</div></div>}
            </>}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
