import type { Exercise } from "@/lib/types"
import { getSupabaseClient } from "./client"

type ExerciseRow = {
  id: string
  clinic_id: string
  name: string
  description: string
  detail?: string | null
  category: string
  subcategory?: string | null
  muscle_group: string
  difficulty: Exercise["difficulty"]
  instructions: string
  repetitions: string
  video_url: string | null
}

function mapExerciseRow(row: ExerciseRow): Exercise {
  return {
    id: row.id,
    clinicId: row.clinic_id,
    name: row.name,
    description: row.description,
    detail: row.detail ?? undefined,
    category: row.category,
    subcategory: row.subcategory ?? undefined,
    muscleGroup: row.muscle_group,
    difficulty: row.difficulty,
    instructions: row.instructions,
    repetitions: row.repetitions,
    videoUrl: row.video_url ?? undefined,
  }
}

function mapExerciseToInsert(clinicId: string, exercise: Omit<Exercise, "id" | "clinicId">) {
  return {
    clinic_id: clinicId,
    name: exercise.name,
    description: exercise.description,
    detail: exercise.detail ?? null,
    category: exercise.category,
    subcategory: exercise.subcategory ?? null,
    muscle_group: exercise.muscleGroup,
    difficulty: exercise.difficulty,
    instructions: exercise.instructions,
    repetitions: exercise.repetitions,
    video_url: exercise.videoUrl ?? null,
  }
}

function hasMissingOptionalExerciseColumn(error: { code?: string; message?: string } | null | undefined) {
  return error?.code === "PGRST204" || /column .*subcategory.* does not exist|column .*detail.* does not exist|Could not find the .*subcategory|Could not find the .*detail/i.test(error?.message ?? "")
}

export async function fetchExercisesFromSupabase(clinicId: string): Promise<Exercise[]> {
  const supabase = getSupabaseClient() as any
  const { data, error } = await supabase
    .from("exercises")
    .select("*")
    .eq("clinic_id", clinicId)
    .order("name", { ascending: true })

  if (error) throw error
  return (data ?? []).map((row: ExerciseRow) => mapExerciseRow(row))
}

export async function createExerciseInSupabase(
  clinicId: string,
  exercise: Omit<Exercise, "id" | "clinicId">,
): Promise<Exercise> {
  const supabase = getSupabaseClient() as any
  const { data, error } = await supabase
    .from("exercises")
    .insert(mapExerciseToInsert(clinicId, exercise))
    .select("*")
    .single()

  if (error && hasMissingOptionalExerciseColumn(error)) {
    const payload = mapExerciseToInsert(clinicId, exercise)
    delete (payload as { subcategory?: string | null }).subcategory
    delete (payload as { detail?: string | null }).detail

    const fallback = await supabase
      .from("exercises")
      .insert(payload)
      .select("*")
      .single()

    if (fallback.error || !fallback.data) {
      throw fallback.error ?? new Error("No se pudo crear ejercicio")
    }

    return mapExerciseRow(fallback.data as ExerciseRow)
  }

  if (error || !data) throw error ?? new Error("No se pudo crear ejercicio")
  return mapExerciseRow(data as ExerciseRow)
}

export async function updateExerciseInSupabase(id: string, data: Partial<Exercise>): Promise<void> {
  const supabase = getSupabaseClient() as any
  const payload: Record<string, unknown> = {}

  if (data.name !== undefined) payload.name = data.name
  if (data.description !== undefined) payload.description = data.description
  if (data.detail !== undefined) payload.detail = data.detail || null
  if (data.category !== undefined) payload.category = data.category
  if (data.subcategory !== undefined) payload.subcategory = data.subcategory || null
  if (data.muscleGroup !== undefined) payload.muscle_group = data.muscleGroup
  if (data.difficulty !== undefined) payload.difficulty = data.difficulty
  if (data.instructions !== undefined) payload.instructions = data.instructions
  if (data.repetitions !== undefined) payload.repetitions = data.repetitions
  if (data.videoUrl !== undefined) payload.video_url = data.videoUrl || null

  if (Object.keys(payload).length === 0) return

  const { error } = await supabase.from("exercises").update(payload).eq("id", id)
  if (error && hasMissingOptionalExerciseColumn(error)) {
    delete payload.detail
    delete payload.subcategory
    const fallback = await supabase.from("exercises").update(payload).eq("id", id)
    if (fallback.error) throw fallback.error
    return
  }
  if (error) throw error
}

export async function deleteExerciseInSupabase(id: string): Promise<void> {
  const supabase = getSupabaseClient() as any
  const { error } = await supabase.from("exercises").delete().eq("id", id)
  if (error) throw error
}
