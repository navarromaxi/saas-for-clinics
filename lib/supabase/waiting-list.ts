import type { WaitingListEntry } from "@/lib/types"
import { getSupabaseClient } from "./client"

type WaitingListRow = {
  id: string
  clinic_id: string
  patient_id: string | null
  contact_name?: string | null
  contact_phone?: string | null
  reason: string
  priority: WaitingListEntry["priority"]
  preferred_days: string[]
  preferred_time: string
  added_at: string
  status: string
  notes: string
}

function mapDbStatusToApp(status: string): WaitingListEntry["status"] {
  if (status === "agendado") return "asignado"
  if (status === "contactado") return "contactado"
  return "esperando"
}

function mapAppStatusToDb(status: WaitingListEntry["status"]): string {
  if (status === "asignado") return "agendado"
  return status
}

function normalizeNullableText(value: string | null | undefined): string | null {
  const normalized = value?.trim()
  return normalized ? normalized : null
}

function mapWaitingListRow(row: WaitingListRow): WaitingListEntry {
  return {
    id: row.id,
    clinicId: row.clinic_id,
    patientId: row.patient_id ?? undefined,
    contactName: row.contact_name ?? undefined,
    contactPhone: row.contact_phone ?? undefined,
    reason: row.reason,
    priority: row.priority,
    preferredDays: row.preferred_days ?? [],
    preferredTime: row.preferred_time,
    addedAt: row.added_at,
    status: mapDbStatusToApp(row.status),
    notes: row.notes,
  }
}

function mapWaitingListToInsert(clinicId: string, entry: Omit<WaitingListEntry, "id" | "clinicId" | "addedAt">) {
  return {
    clinic_id: clinicId,
    patient_id: normalizeNullableText(entry.patientId),
    contact_name: normalizeNullableText(entry.contactName),
    contact_phone: normalizeNullableText(entry.contactPhone),
    reason: entry.reason,
    priority: entry.priority,
    preferred_days: entry.preferredDays,
    preferred_time: entry.preferredTime,
    status: mapAppStatusToDb(entry.status),
    notes: entry.notes,
  }
}

export async function fetchWaitingListFromSupabase(clinicId: string): Promise<WaitingListEntry[]> {
  const supabase = getSupabaseClient() as any
  const { data, error } = await supabase
    .from("waiting_list_entries")
    .select("*")
    .eq("clinic_id", clinicId)
    .order("added_at", { ascending: false })

  if (error) throw error
  return (data ?? []).map((row: WaitingListRow) => mapWaitingListRow(row))
}

export async function createWaitingListEntryInSupabase(
  clinicId: string,
  entry: Omit<WaitingListEntry, "id" | "clinicId" | "addedAt">,
): Promise<WaitingListEntry> {
  const supabase = getSupabaseClient() as any
  const { data, error } = await supabase
    .from("waiting_list_entries")
    .insert(mapWaitingListToInsert(clinicId, entry))
    .select("*")
    .single()

  if (error || !data) throw error ?? new Error("No se pudo crear entrada en lista de espera")
  return mapWaitingListRow(data as WaitingListRow)
}

export async function updateWaitingListEntryInSupabase(id: string, data: Partial<WaitingListEntry>): Promise<void> {
  const supabase = getSupabaseClient() as any
  const payload: Record<string, unknown> = {}

  if (data.patientId !== undefined) payload.patient_id = normalizeNullableText(data.patientId)
  if (data.contactName !== undefined) payload.contact_name = normalizeNullableText(data.contactName)
  if (data.contactPhone !== undefined) payload.contact_phone = normalizeNullableText(data.contactPhone)
  if (data.reason !== undefined) payload.reason = data.reason
  if (data.priority !== undefined) payload.priority = data.priority
  if (data.preferredDays !== undefined) payload.preferred_days = data.preferredDays
  if (data.preferredTime !== undefined) payload.preferred_time = data.preferredTime
  if (data.status !== undefined) payload.status = mapAppStatusToDb(data.status)
  if (data.notes !== undefined) payload.notes = data.notes

  if (Object.keys(payload).length === 0) return

  const { error } = await supabase.from("waiting_list_entries").update(payload).eq("id", id)
  if (error) throw error
}

export async function deleteWaitingListEntryInSupabase(id: string): Promise<void> {
  const supabase = getSupabaseClient() as any
  const { error } = await supabase.from("waiting_list_entries").delete().eq("id", id)
  if (error) throw error
}
