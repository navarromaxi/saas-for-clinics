import { getSupabaseClient } from "./client"

export async function fetchPatientRoutineAssignmentFromSupabase(patientId: string) {
  const supabase = getSupabaseClient() as any
  const { data, error } = await supabase
    .from("patient_routine_assignments")
    .select("routine_id, notes")
    .eq("patient_id", patientId)
    .maybeSingle()
  if (error) throw error
  return data as { routine_id: string; notes: string } | null
}

export async function assignRoutineToPatientInSupabase(input: {
  clinicId: string
  patientId: string
  routineId: string
  notes?: string
}) {
  const supabase = getSupabaseClient() as any
  const { error } = await supabase.from("patient_routine_assignments").upsert(
    {
      clinic_id: input.clinicId,
      patient_id: input.patientId,
      routine_id: input.routineId,
      notes: input.notes?.trim() ?? "",
      updated_at: new Date().toISOString(),
    },
    { onConflict: "patient_id" },
  )
  if (error) throw error
}
