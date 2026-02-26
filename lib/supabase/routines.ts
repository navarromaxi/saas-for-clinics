import type { Routine } from "@/lib/types"
import { getSupabaseClient } from "./client"

type RoutineRow = {
  id: string
  clinic_id: string
  name: string
  description: string
  goal: string
  difficulty: Routine["difficulty"]
  exercise_items: Routine["exerciseItems"]
  created_at: string
  updated_at: string
}

function mapRoutineRow(row: RoutineRow): Routine {
  return {
    id: row.id,
    clinicId: row.clinic_id,
    name: row.name,
    description: row.description,
    goal: row.goal,
    difficulty: row.difficulty,
    exerciseItems: Array.isArray(row.exercise_items) ? row.exercise_items : [],
    createdAt: row.created_at.slice(0, 10),
    updatedAt: row.updated_at.slice(0, 10),
  }
}

function mapRoutineToInsert(clinicId: string, routine: Omit<Routine, "id" | "clinicId" | "createdAt" | "updatedAt">) {
  return {
    clinic_id: clinicId,
    name: routine.name,
    description: routine.description,
    goal: routine.goal,
    difficulty: routine.difficulty,
    exercise_items: routine.exerciseItems,
  }
}

function isMissingTableError(error: any) {
  return error?.code === "42P01" || String(error?.message ?? "").toLowerCase().includes("relation")
}

export async function fetchRoutinesFromSupabase(clinicId: string): Promise<Routine[]> {
  const supabase = getSupabaseClient() as any
  const { data, error } = await supabase
    .from("routines")
    .select("*")
    .eq("clinic_id", clinicId)
    .order("updated_at", { ascending: false })

  if (error) {
    if (isMissingTableError(error)) return []
    throw error
  }

  return (data ?? []).map((row: RoutineRow) => mapRoutineRow(row))
}

export async function createRoutineInSupabase(
  clinicId: string,
  routine: Omit<Routine, "id" | "clinicId" | "createdAt" | "updatedAt">,
): Promise<Routine> {
  const supabase = getSupabaseClient() as any
  const { data, error } = await supabase
    .from("routines")
    .insert(mapRoutineToInsert(clinicId, routine))
    .select("*")
    .single()

  if (error || !data) throw error ?? new Error("No se pudo crear rutina")
  return mapRoutineRow(data as RoutineRow)
}

export async function updateRoutineInSupabase(id: string, data: Partial<Routine>): Promise<void> {
  const supabase = getSupabaseClient() as any
  const payload: Record<string, unknown> = {}

  if (data.name !== undefined) payload.name = data.name
  if (data.description !== undefined) payload.description = data.description
  if (data.goal !== undefined) payload.goal = data.goal
  if (data.difficulty !== undefined) payload.difficulty = data.difficulty
  if (data.exerciseItems !== undefined) payload.exercise_items = data.exerciseItems

  if (Object.keys(payload).length === 0) return

  const { error } = await supabase.from("routines").update(payload).eq("id", id)
  if (error) throw error
}

export async function deleteRoutineInSupabase(id: string): Promise<void> {
  const supabase = getSupabaseClient() as any
  const { error } = await supabase.from("routines").delete().eq("id", id)
  if (error) throw error
}

