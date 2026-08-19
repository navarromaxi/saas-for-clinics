import { getSupabaseClient } from "./client"

export type PatientCheckIn = {
  id: string
  patientId: string
  appointmentId?: string
  checkedInAt: string
  patientName: string
  appointmentLabel?: string
  professionalName?: string
}

export async function fetchPatientCheckInsFromSupabase(clinicId: string, from: string): Promise<PatientCheckIn[]> {
  const supabase = getSupabaseClient() as any
  const { data, error } = await supabase
    .from("patient_check_ins")
    .select("id, patient_id, appointment_id, checked_in_at, patients(first_name, last_name), appointments(start_time, type, professional_name)")
    .eq("clinic_id", clinicId)
    .gte("checked_in_at", from)
    .order("checked_in_at", { ascending: false })
  if (error) throw error
  return (data ?? []).map((row: any) => ({
    id: row.id,
    patientId: row.patient_id,
    appointmentId: row.appointment_id ?? undefined,
    checkedInAt: row.checked_in_at,
    patientName: `${row.patients?.first_name ?? "Paciente"} ${row.patients?.last_name ?? ""}`.trim(),
    appointmentLabel: row.appointments ? `${row.appointments.start_time} · ${row.appointments.type}` : undefined,
    professionalName: row.appointments?.professional_name ?? undefined,
  }))
}
