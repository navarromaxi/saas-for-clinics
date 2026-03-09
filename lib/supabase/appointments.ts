import type { Appointment } from "@/lib/types"
import { getSupabaseClient } from "./client"

type AppointmentRow = {
  id: string
  clinic_id: string
  branch_id: string | null
  patient_id: string
  professional_name: string | null
  date: string
  start_time: string
  end_time: string
  status: Appointment["status"]
  type: string
  notes: string
}

function mapAppointmentRow(row: AppointmentRow): Appointment {
  return {
    id: row.id,
    clinicId: row.clinic_id,
    branchId: row.branch_id ?? undefined,
    patientId: row.patient_id,
    professionalName: row.professional_name ?? undefined,
    date: row.date,
    startTime: row.start_time,
    endTime: row.end_time,
    status: row.status,
    type: row.type,
    notes: row.notes,
  }
}

function mapAppointmentToInsert(
  clinicId: string,
  appointment: Omit<Appointment, "id" | "clinicId">,
) {
  return {
    clinic_id: clinicId,
    branch_id: appointment.branchId ?? null,
    patient_id: appointment.patientId,
    professional_name: appointment.professionalName ?? null,
    date: appointment.date,
    start_time: appointment.startTime,
    end_time: appointment.endTime,
    status: appointment.status,
    type: appointment.type,
    notes: appointment.notes,
  }
}

function isMissingBranchColumnError(error: any): boolean {
  const code = String(error?.code ?? "")
  const details = String(error?.details ?? "").toLowerCase()
  const message = String(error?.message ?? "").toLowerCase()
  return (
    code === "42703" ||
    details.includes("branch_id") ||
    message.includes("branch_id") ||
    details.includes("professional_name") ||
    message.includes("professional_name")
  )
}

export async function fetchAppointmentsFromSupabase(clinicId: string): Promise<Appointment[]> {
  const supabase = getSupabaseClient() as any
  const { data, error } = await supabase
    .from("appointments")
    .select("*")
    .eq("clinic_id", clinicId)
    .order("date", { ascending: true })
    .order("start_time", { ascending: true })

  if (error) throw error
  return (data ?? []).map((row: AppointmentRow) => mapAppointmentRow(row))
}

export async function createAppointmentInSupabase(
  clinicId: string,
  appointment: Omit<Appointment, "id" | "clinicId">,
): Promise<Appointment> {
  const supabase = getSupabaseClient() as any
  let { data, error } = await supabase
    .from("appointments")
    .insert(mapAppointmentToInsert(clinicId, appointment))
    .select("*")
    .single()

  if (error && isMissingBranchColumnError(error)) {
    const fallbackPayload = mapAppointmentToInsert(clinicId, appointment)
    delete (fallbackPayload as any).branch_id
    const retry = await supabase.from("appointments").insert(fallbackPayload).select("*").single()
    data = retry.data
    error = retry.error
  }

  if (error || !data) throw error ?? new Error("No se pudo crear cita")
  return mapAppointmentRow(data as AppointmentRow)
}

export async function updateAppointmentInSupabase(id: string, data: Partial<Appointment>): Promise<void> {
  const supabase = getSupabaseClient() as any
  const payload: Record<string, unknown> = {}

  if (data.patientId !== undefined) payload.patient_id = data.patientId
  if (data.branchId !== undefined) payload.branch_id = data.branchId || null
  if (data.professionalName !== undefined) payload.professional_name = data.professionalName || null
  if (data.date !== undefined) payload.date = data.date
  if (data.startTime !== undefined) payload.start_time = data.startTime
  if (data.endTime !== undefined) payload.end_time = data.endTime
  if (data.status !== undefined) payload.status = data.status
  if (data.type !== undefined) payload.type = data.type
  if (data.notes !== undefined) payload.notes = data.notes

  if (Object.keys(payload).length === 0) return

  let { error } = await supabase.from("appointments").update(payload).eq("id", id)
  if (
    error &&
    isMissingBranchColumnError(error) &&
    ("branch_id" in payload || "professional_name" in payload)
  ) {
    delete payload.branch_id
    delete payload.professional_name
    const retry = await supabase.from("appointments").update(payload).eq("id", id)
    error = retry.error
  }
  if (error) throw error
}

export async function deleteAppointmentInSupabase(id: string): Promise<void> {
  const supabase = getSupabaseClient() as any
  const { error } = await supabase.from("appointments").delete().eq("id", id)
  if (error) throw error
}
