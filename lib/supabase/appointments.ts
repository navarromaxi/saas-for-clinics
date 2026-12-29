import type { Appointment } from "@/lib/types"
import { getSupabaseClient } from "./client"
import { getSignedDocumentUrl, isStoragePath } from "./storage"
import { readAllPages } from "./read-pages"

type AppointmentRow = {
  id: string
  clinic_id: string
  branch_id: string | null
  patient_id: string | null
  professional_name: string | null
  google_calendar_id?: string | null
  google_event_id?: string | null
  booking_source?: Appointment["bookingSource"] | null
  requester_first_name?: string | null
  requester_last_name?: string | null
  requester_phone?: string | null
  reservation_deposit_amount?: number | null
  reservation_accepted_terms?: boolean | null
  reservation_receipt?: Appointment["reservationReceipt"] | null
  approved_at?: string | null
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
    patientId: row.patient_id ?? undefined,
    professionalName: row.professional_name ?? undefined,
    googleCalendarId: row.google_calendar_id ?? undefined,
    googleEventId: row.google_event_id ?? undefined,
    bookingSource: row.booking_source ?? undefined,
    requesterFirstName: row.requester_first_name ?? undefined,
    requesterLastName: row.requester_last_name ?? undefined,
    requesterPhone: row.requester_phone ?? undefined,
    reservationDepositAmount: row.reservation_deposit_amount != null ? Number(row.reservation_deposit_amount) : undefined,
    reservationAcceptedTerms: row.reservation_accepted_terms ?? undefined,
    reservationReceipt: row.reservation_receipt ?? undefined,
    approvedAt: row.approved_at ?? undefined,
    date: row.date,
    startTime: row.start_time,
    endTime: row.end_time,
    status: row.status,
    type: row.type,
    notes: row.notes,
  }
}

async function hydrateReservationReceipt(appointment: Appointment): Promise<Appointment> {
  const receipt = appointment.reservationReceipt
  if (!receipt?.storagePath && !receipt?.url) {
    return appointment
  }

  const source = receipt.storagePath || receipt.url
  if (!source || !isStoragePath(source)) {
    return appointment
  }

  try {
    const signedUrl = await getSignedDocumentUrl(source)
    return {
      ...appointment,
      reservationReceipt: {
        ...receipt,
        url: signedUrl,
      },
    }
  } catch {
    return appointment
  }
}

function mapAppointmentToInsert(
  clinicId: string,
  appointment: Omit<Appointment, "id" | "clinicId">,
) {
  return {
    clinic_id: clinicId,
    branch_id: appointment.branchId ?? null,
    patient_id: appointment.patientId || null,
    professional_name: appointment.professionalName ?? null,
    google_calendar_id: appointment.googleCalendarId ?? null,
    google_event_id: appointment.googleEventId ?? null,
    booking_source: appointment.bookingSource ?? "manual",
    requester_first_name: appointment.requesterFirstName ?? null,
    requester_last_name: appointment.requesterLastName ?? null,
    requester_phone: appointment.requesterPhone ?? null,
    reservation_deposit_amount: appointment.reservationDepositAmount ?? null,
    reservation_accepted_terms: appointment.reservationAcceptedTerms ?? false,
    reservation_receipt: appointment.reservationReceipt ?? null,
    approved_at: appointment.approvedAt ?? null,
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

function isMissingGoogleCalendarColumnError(error: any): boolean {
  const code = String(error?.code ?? "")
  const details = String(error?.details ?? "").toLowerCase()
  const message = String(error?.message ?? "").toLowerCase()
  return (
    code === "42703" ||
    details.includes("google_calendar_id") ||
    message.includes("google_calendar_id") ||
    details.includes("google_event_id") ||
    message.includes("google_event_id")
  )
}

export type AppointmentQuery = { from?: string; to?: string; branchId?: string; status?: Appointment["status"] }

export async function fetchAppointmentsFromSupabase(clinicId: string, filters: AppointmentQuery = {}): Promise<Appointment[]> {
  const supabase = getSupabaseClient() as any
  const data = await readAllPages<AppointmentRow>((from, to) => {
    let query = supabase.from("appointments").select("*").eq("clinic_id", clinicId)
    if (filters.from) query = query.gte("date", filters.from)
    if (filters.to) query = query.lte("date", filters.to)
    if (filters.branchId) query = query.eq("branch_id", filters.branchId)
    if (filters.status) query = query.eq("status", filters.status)
    return query.order("date").order("start_time").order("id").range(from, to)
  })
  const mapped = data.map(mapAppointmentRow)
  return Promise.all(mapped.map((appointment: Appointment) => hydrateReservationReceipt(appointment)))
}

export async function fetchTodayAppointmentNotices(clinicId: string, date: string) {
  const supabase = getSupabaseClient() as any
  const { data, error } = await supabase.from("appointments")
    .select("id, patient_id, branch_id, requester_first_name, requester_last_name, start_time, end_time, type")
    .eq("clinic_id", clinicId).eq("date", date).eq("status", "programado")
    .order("start_time").order("id").limit(8)
  if (error) throw error
  const rows = (data ?? []) as Pick<AppointmentRow, "id" | "patient_id" | "branch_id" | "requester_first_name" | "requester_last_name" | "start_time" | "end_time" | "type">[]
  const ids = [...new Set(rows.flatMap((row) => row.patient_id ? [row.patient_id] : []))]
  const names = new Map<string, string>()
  if (ids.length) {
    const result = await supabase.from("patients").select("id, first_name, last_name").eq("clinic_id", clinicId).in("id", ids)
    if (result.error) throw result.error
    for (const patient of result.data ?? []) names.set(patient.id, `${patient.first_name} ${patient.last_name}`)
  }
  return rows.map((row) => ({ id: row.id, branchId: row.branch_id ?? undefined,
    startTime: row.start_time, endTime: row.end_time, type: row.type,
    patientName: names.get(row.patient_id ?? "") || [row.requester_first_name, row.requester_last_name].filter(Boolean).join(" ") || "Paciente" }))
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

  if (error && (isMissingBranchColumnError(error) || isMissingGoogleCalendarColumnError(error))) {
    const fallbackPayload = mapAppointmentToInsert(clinicId, appointment)
    if (isMissingBranchColumnError(error)) {
      delete (fallbackPayload as any).branch_id
    }
    if (isMissingGoogleCalendarColumnError(error)) {
      delete (fallbackPayload as any).google_calendar_id
      delete (fallbackPayload as any).google_event_id
    }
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

  if (data.patientId !== undefined) payload.patient_id = data.patientId || null
  if (data.branchId !== undefined) payload.branch_id = data.branchId || null
  if (data.professionalName !== undefined) payload.professional_name = data.professionalName || null
  if (data.googleCalendarId !== undefined) payload.google_calendar_id = data.googleCalendarId || null
  if (data.googleEventId !== undefined) payload.google_event_id = data.googleEventId || null
  if (data.bookingSource !== undefined) payload.booking_source = data.bookingSource || null
  if (data.requesterFirstName !== undefined) payload.requester_first_name = data.requesterFirstName || null
  if (data.requesterLastName !== undefined) payload.requester_last_name = data.requesterLastName || null
  if (data.requesterPhone !== undefined) payload.requester_phone = data.requesterPhone || null
  if (data.reservationDepositAmount !== undefined) payload.reservation_deposit_amount = data.reservationDepositAmount
  if (data.reservationAcceptedTerms !== undefined) payload.reservation_accepted_terms = data.reservationAcceptedTerms
  if (data.reservationReceipt !== undefined) payload.reservation_receipt = data.reservationReceipt || null
  if (data.approvedAt !== undefined) payload.approved_at = data.approvedAt || null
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
    (
      (isMissingBranchColumnError(error) && ("branch_id" in payload || "professional_name" in payload)) ||
      (isMissingGoogleCalendarColumnError(error) && ("google_calendar_id" in payload || "google_event_id" in payload))
    )
  ) {
    if (isMissingBranchColumnError(error)) {
      delete payload.branch_id
      delete payload.professional_name
    }
    if (isMissingGoogleCalendarColumnError(error)) {
      delete payload.google_calendar_id
      delete payload.google_event_id
    }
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
