import type { Branch, WeekSchedule } from "@/lib/types"
import { getSupabaseClient } from "./client"

type BranchRow = {
  id: string
  clinic_id: string
  name: string
  google_calendar_id?: string | null
  google_calendar_summary?: string | null
  google_calendar_connected?: boolean | null
  schedule: WeekSchedule
  is_active: boolean
  is_primary: boolean
}

function mapBranchRow(row: BranchRow): Branch {
  return {
    id: row.id,
    clinicId: row.clinic_id,
    name: row.name,
    googleCalendarId: row.google_calendar_id ?? undefined,
    googleCalendarSummary: row.google_calendar_summary ?? undefined,
    googleCalendarConnected: row.google_calendar_connected ?? undefined,
    schedule: row.schedule,
    isActive: row.is_active,
    isPrimary: row.is_primary,
  }
}

function mapBranchToInsert(clinicId: string, branch: Omit<Branch, "id" | "clinicId">) {
  return {
    clinic_id: clinicId,
    name: branch.name,
    google_calendar_id: branch.googleCalendarId ?? null,
    google_calendar_summary: branch.googleCalendarSummary ?? null,
    google_calendar_connected: branch.googleCalendarConnected ?? null,
    schedule: branch.schedule,
    is_active: branch.isActive,
    is_primary: branch.isPrimary,
  }
}

export async function fetchBranchesFromSupabase(clinicId: string): Promise<Branch[]> {
  const supabase = getSupabaseClient() as any
  const { data, error } = await supabase
    .from("clinic_branches")
    .select("*")
    .eq("clinic_id", clinicId)
    .order("is_primary", { ascending: false })
    .order("name", { ascending: true })

  if (error) throw error
  return (data ?? []).map((row: BranchRow) => mapBranchRow(row))
}

export async function createBranchInSupabase(
  clinicId: string,
  branch: Omit<Branch, "id" | "clinicId">,
): Promise<Branch> {
  const supabase = getSupabaseClient() as any
  const { data, error } = await supabase
    .from("clinic_branches")
    .insert(mapBranchToInsert(clinicId, branch))
    .select("*")
    .single()

  if (error || !data) throw error ?? new Error("No se pudo crear sucursal")
  return mapBranchRow(data as BranchRow)
}

export async function updateBranchInSupabase(id: string, data: Partial<Branch>): Promise<void> {
  const supabase = getSupabaseClient() as any
  const payload: Record<string, unknown> = {}

  if (data.name !== undefined) payload.name = data.name
  if (data.googleCalendarId !== undefined) payload.google_calendar_id = data.googleCalendarId || null
  if (data.googleCalendarSummary !== undefined) payload.google_calendar_summary = data.googleCalendarSummary || null
  if (data.googleCalendarConnected !== undefined) payload.google_calendar_connected = data.googleCalendarConnected
  if (data.schedule !== undefined) payload.schedule = data.schedule
  if (data.isActive !== undefined) payload.is_active = data.isActive
  if (data.isPrimary !== undefined) payload.is_primary = data.isPrimary

  if (Object.keys(payload).length === 0) return

  const { error } = await supabase.from("clinic_branches").update(payload).eq("id", id)
  if (error) throw error
}
