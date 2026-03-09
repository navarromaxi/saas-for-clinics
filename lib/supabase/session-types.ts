import type { SessionType } from "@/lib/types"
import { getSupabaseClient } from "./client"

type SessionTypeRow = {
  id: string
  clinic_id: string
  name: string
  is_active: boolean
  sort_order: number
}

function mapSessionTypeRow(row: SessionTypeRow): SessionType {
  return {
    id: row.id,
    clinicId: row.clinic_id,
    name: row.name,
    isActive: row.is_active,
    sortOrder: row.sort_order,
  }
}

function isMissingSessionTypesTableError(error: any): boolean {
  const code = String(error?.code ?? "")
  const message = String(error?.message ?? "").toLowerCase()
  const details = String(error?.details ?? "").toLowerCase()
  return (
    code === "42P01" ||
    code === "PGRST205" ||
    message.includes("session_types") ||
    details.includes("session_types")
  )
}

export async function fetchSessionTypesFromSupabase(clinicId: string): Promise<SessionType[]> {
  const supabase = getSupabaseClient() as any
  const { data, error } = await supabase
    .from("session_types")
    .select("*")
    .eq("clinic_id", clinicId)
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: true })

  if (error) throw error
  return (data ?? []).map((row: SessionTypeRow) => mapSessionTypeRow(row))
}

export async function ensureDefaultSessionTypesInSupabase(
  clinicId: string,
  defaults: SessionType[],
): Promise<SessionType[]> {
  try {
    const existing = await fetchSessionTypesFromSupabase(clinicId)
    if (existing.length > 0) return existing
  } catch (error) {
    if (isMissingSessionTypesTableError(error)) {
      return defaults.map((item) => ({ ...item, clinicId }))
    }
    throw error
  }

  const supabase = getSupabaseClient() as any
  const payload = defaults.map((item, index) => ({
    clinic_id: clinicId,
    name: item.name,
    is_active: item.isActive,
    sort_order: item.sortOrder || index + 1,
  }))

  const { data, error } = await supabase.from("session_types").insert(payload).select("*")
  if (error) {
    if (isMissingSessionTypesTableError(error)) {
      return defaults.map((item) => ({ ...item, clinicId }))
    }
    throw error
  }
  return (data ?? []).map((row: SessionTypeRow) => mapSessionTypeRow(row))
}

export async function createSessionTypeInSupabase(
  clinicId: string,
  data: Omit<SessionType, "id" | "clinicId">,
): Promise<SessionType> {
  const supabase = getSupabaseClient() as any
  const { data: row, error } = await supabase
    .from("session_types")
    .insert({
      clinic_id: clinicId,
      name: data.name,
      is_active: data.isActive,
      sort_order: data.sortOrder,
    })
    .select("*")
    .single()
  if (error) throw error
  return mapSessionTypeRow(row as SessionTypeRow)
}

export async function updateSessionTypeInSupabase(id: string, data: Partial<SessionType>): Promise<void> {
  const supabase = getSupabaseClient() as any
  const payload: Record<string, unknown> = {}
  if (data.name !== undefined) payload.name = data.name
  if (data.isActive !== undefined) payload.is_active = data.isActive
  if (data.sortOrder !== undefined) payload.sort_order = data.sortOrder
  if (Object.keys(payload).length === 0) return

  const { error } = await supabase.from("session_types").update(payload).eq("id", id)
  if (error) throw error
}

export async function deleteSessionTypeInSupabase(id: string): Promise<void> {
  const supabase = getSupabaseClient() as any
  const { error } = await supabase.from("session_types").delete().eq("id", id)
  if (error) throw error
}

