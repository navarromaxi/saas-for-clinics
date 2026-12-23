import { NextRequest, NextResponse } from "next/server"
import { getServiceRoleSupabaseClient } from "@/lib/supabase/server"

const normalizeCedula = (value: string) => value.replace(/\D/g, "")

export async function POST(request: NextRequest, { params }: { params: Promise<{ clinicId: string }> }) {
  try {
    const { clinicId } = await params
    const body = await request.json().catch(() => null) as { cedula?: unknown } | null
    const cedula = normalizeCedula(typeof body?.cedula === "string" ? body.cedula : "")
    if (cedula.length < 6 || cedula.length > 12) throw new Error("invalid")
    const supabase = getServiceRoleSupabaseClient() as any
    const { data: patients, error: patientError } = await supabase.from("patients").select("id, cedula").eq("clinic_id", clinicId).eq("status", "activo")
    if (patientError) throw patientError
    const patient = (patients ?? []).find((item: { cedula?: string | null }) => normalizeCedula(item.cedula ?? "") === cedula)
    if (!patient) throw new Error("not-found")
    const { data: assignment, error: assignmentError } = await supabase.from("patient_routine_assignments").select("routine_id, notes").eq("clinic_id", clinicId).eq("patient_id", patient.id).maybeSingle()
    if (assignmentError || !assignment) throw new Error("no-routine")
    const { data: routine, error: routineError } = await supabase.from("routines").select("name, description, goal, exercise_items").eq("id", assignment.routine_id).eq("clinic_id", clinicId).maybeSingle()
    if (routineError || !routine) throw new Error("no-routine")
    const ids = (routine.exercise_items ?? []).map((item: { exerciseId?: string }) => item.exerciseId).filter(Boolean)
    const { data: exercises } = ids.length ? await supabase.from("exercises").select("id, name, description, instructions, video_url").in("id", ids) : { data: [] }
    const byId = new Map<string, { id: string; name: string; description?: string; instructions?: string; repetitions?: string; video_url?: string }>((exercises ?? []).map((item: { id: string; name: string; description?: string; instructions?: string; repetitions?: string; video_url?: string }) => [item.id, item]))
    return NextResponse.json({ routine: { name: routine.name, description: routine.description ?? "", goal: routine.goal ?? "", notes: assignment.notes ?? "", exercises: (routine.exercise_items ?? []).map((item: any) => ({ name: byId.get(item.exerciseId)?.name ?? "Ejercicio", description: byId.get(item.exerciseId)?.description ?? "", instructions: item.instructions ?? byId.get(item.exerciseId)?.instructions ?? "", sets: item.sets ?? "", repetitions: item.repetitions ?? "", videoUrl: byId.get(item.exerciseId)?.video_url ?? "" })) } })
  } catch {
    return NextResponse.json({ error: "No encontramos una rutina disponible. Consultá al profesional." }, { status: 200 })
  }
}
