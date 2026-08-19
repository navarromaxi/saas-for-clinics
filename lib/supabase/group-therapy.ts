import { getSupabaseClient } from "./client"

export type GroupTherapySession = { id: string; publicToken: string; name: string; description: string; professionalName?: string; date: string; startTime: string; endTime: string; capacity: number; registrations: Array<{ patientId: string; patientName: string }> }

export async function fetchGroupTherapySessions(clinicId: string): Promise<GroupTherapySession[]> {
  const supabase = getSupabaseClient() as any
  const { data, error } = await supabase.from("group_therapy_sessions").select("id, public_token, name, description, professional_name, date, start_time, end_time, capacity, group_therapy_registrations(patient_id, patients(first_name, last_name))").eq("clinic_id", clinicId).gte("date", new Date().toISOString().slice(0, 10)).order("date").order("start_time")
  if (error) throw error
  return (data ?? []).map((row: any) => ({ id: row.id, publicToken: row.public_token, name: row.name, description: row.description ?? "", professionalName: row.professional_name ?? undefined, date: row.date, startTime: row.start_time.slice(0, 5), endTime: row.end_time.slice(0, 5), capacity: row.capacity, registrations: (row.group_therapy_registrations ?? []).map((registration: any) => ({ patientId: registration.patient_id, patientName: `${registration.patients?.first_name ?? "Paciente"} ${registration.patients?.last_name ?? ""}`.trim() })) }))
}

export async function createGroupTherapySession(input: { clinicId: string; branchId?: string; name: string; description: string; professionalName?: string; date: string; startTime: string; endTime: string; capacity: number }) {
  const supabase = getSupabaseClient() as any
  const { error } = await supabase.from("group_therapy_sessions").insert({ clinic_id: input.clinicId, branch_id: input.branchId || null, name: input.name, description: input.description, professional_name: input.professionalName || null, date: input.date, start_time: input.startTime, end_time: input.endTime, capacity: input.capacity })
  if (error) throw error
}

export async function registerPatientInGroupSession(sessionId: string, patientId: string) {
  const supabase = getSupabaseClient() as any
  const { error } = await supabase.from("group_therapy_registrations").insert({ session_id: sessionId, patient_id: patientId })
  if (error) throw error
}
