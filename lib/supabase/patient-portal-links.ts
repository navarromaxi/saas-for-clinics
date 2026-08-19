import { getSupabaseClient } from "./client"

export async function createPatientPortalLinkInSupabase(input: { clinicId: string; patientId: string; token: string }) {
  const supabase = getSupabaseClient() as any
  const expiresAt = new Date()
  expiresAt.setMonth(expiresAt.getMonth() + 6)
  const { error } = await supabase.from("patient_portal_links").upsert({
    clinic_id: input.clinicId,
    patient_id: input.patientId,
    token: input.token,
    is_active: true,
    expires_at: expiresAt.toISOString(),
    updated_at: new Date().toISOString(),
  }, { onConflict: "patient_id" })
  if (error) throw error
}
