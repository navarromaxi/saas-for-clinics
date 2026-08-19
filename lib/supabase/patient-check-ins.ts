import { getSupabaseClient } from "./client"

export async function registerPatientCheckInInSupabase(input: {
  clinicId: string
  patientId: string
  appointmentId?: string
}) {
  const supabase = getSupabaseClient() as any
  const { data: auth } = await supabase.auth.getUser()
  const { error } = await supabase.from("patient_check_ins").insert({
    clinic_id: input.clinicId,
    patient_id: input.patientId,
    appointment_id: input.appointmentId ?? null,
    created_by: auth.user?.id ?? null,
  })
  if (error) throw error
}
