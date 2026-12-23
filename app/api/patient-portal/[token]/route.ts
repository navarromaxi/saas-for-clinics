import { NextResponse } from "next/server"
import { getServiceRoleSupabaseClient } from "@/lib/supabase/server"

export async function GET(_request: Request, { params }: { params: Promise<{ token: string }> }) {
  try {
    const { token } = await params
    const supabase = getServiceRoleSupabaseClient() as any
    const { data: link, error: linkError } = await supabase.from("patient_portal_links")
      .select("clinic_id, patient_id").eq("token", token).eq("is_active", true).gt("expires_at", new Date().toISOString()).maybeSingle()
    if (linkError) throw linkError
    if (!link) return NextResponse.json({ error: "Este enlace no está disponible." }, { status: 404 })

    const { data: assignment, error: assignmentError } = await supabase.from("patient_routine_assignments")
      .select("routine_id, notes").eq("clinic_id", link.clinic_id).eq("patient_id", link.patient_id).maybeSingle()
    if (assignmentError) throw assignmentError
    if (!assignment) return NextResponse.json({ routine: null })
    const { data: routine, error: routineError } = await supabase.from("routines")
      .select("id, name, description, goal, exercise_items").eq("id", assignment.routine_id).maybeSingle()
    if (routineError || !routine) throw routineError ?? new Error("No se encontró la rutina.")
    const exerciseIds = (routine.exercise_items ?? []).map((item: any) => item.exerciseId).filter(Boolean)
    const { data: exercises, error: exercisesError } = exerciseIds.length
      ? await supabase.from("exercises").select("id, name, instructions, repetitions, video_url").in("id", exerciseIds)
      : { data: [], error: null }
    if (exercisesError) throw exercisesError
    const exercisesById = new Map<string, { id: string; name: string; description?: string; instructions?: string; repetitions?: string; video_url?: string }>((exercises ?? []).map((item: { id: string; name: string; description?: string; instructions?: string; repetitions?: string; video_url?: string }) => [item.id, item]))
    return NextResponse.json({ routine: { name: routine.name, description: routine.description ?? "", goal: routine.goal ?? "", notes: assignment.notes ?? "", exercises: (routine.exercise_items ?? []).sort((a: any, b: any) => (a.order ?? 0) - (b.order ?? 0)).map((item: any) => { const exercise = exercisesById.get(item.exerciseId); return { name: exercise?.name ?? "Ejercicio", prescription: item.prescription ?? "", repetitions: exercise?.repetitions ?? "", instructions: exercise?.instructions ?? "", videoUrl: item.videoUrl ?? exercise?.video_url ?? "" } }) } })
  } catch {
    return NextResponse.json({ error: "No se pudo abrir el portal." }, { status: 400 })
  }
}
