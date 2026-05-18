import type { Branch, WeekSchedule } from "@/lib/types"
import { getSupabaseClient } from "./client"

const DEFAULT_ONLINE_BOOKING_DEPOSIT_AMOUNT = 500
const DEFAULT_ONLINE_BOOKING_SLOT_INTERVAL_MINUTES = 30
const DEFAULT_ONLINE_BOOKING_CAPACITY = 1

type BranchRow = {
  id: string
  clinic_id: string
  name: string
  online_booking_slug?: string | null
  google_calendar_id?: string | null
  google_calendar_summary?: string | null
  google_calendar_connected?: boolean | null
  online_booking_enabled?: boolean | null
  online_booking_deposit_amount?: number | null
  online_booking_slot_interval_minutes?: number | null
  online_booking_capacity?: number | null
  online_booking_terms?: string | null
  schedule: WeekSchedule
  is_active: boolean
  is_primary: boolean
}

function mapBranchRow(row: BranchRow): Branch {
  return {
    id: row.id,
    clinicId: row.clinic_id,
    name: row.name,
    onlineBookingSlug: row.online_booking_slug ?? undefined,
    googleCalendarId: row.google_calendar_id ?? undefined,
    googleCalendarSummary: row.google_calendar_summary ?? undefined,
    googleCalendarConnected: row.google_calendar_connected ?? false,
    onlineBookingEnabled: row.online_booking_enabled ?? false,
    onlineBookingDepositAmount: row.online_booking_deposit_amount != null ? Number(row.online_booking_deposit_amount) : DEFAULT_ONLINE_BOOKING_DEPOSIT_AMOUNT,
    onlineBookingSlotIntervalMinutes: row.online_booking_slot_interval_minutes != null ? Number(row.online_booking_slot_interval_minutes) : DEFAULT_ONLINE_BOOKING_SLOT_INTERVAL_MINUTES,
    onlineBookingCapacity: row.online_booking_capacity != null ? Number(row.online_booking_capacity) : DEFAULT_ONLINE_BOOKING_CAPACITY,
    onlineBookingTerms: row.online_booking_terms ?? undefined,
    schedule: row.schedule,
    isActive: row.is_active,
    isPrimary: row.is_primary,
  }
}

function mapBranchToInsert(clinicId: string, branch: Omit<Branch, "id" | "clinicId">) {
  return {
    clinic_id: clinicId,
    name: branch.name,
    online_booking_slug: branch.onlineBookingSlug ?? null,
    google_calendar_id: branch.googleCalendarId ?? null,
    google_calendar_summary: branch.googleCalendarSummary ?? null,
    google_calendar_connected: branch.googleCalendarConnected ?? false,
    online_booking_enabled: branch.onlineBookingEnabled ?? false,
    online_booking_deposit_amount: branch.onlineBookingDepositAmount ?? DEFAULT_ONLINE_BOOKING_DEPOSIT_AMOUNT,
    online_booking_slot_interval_minutes: branch.onlineBookingSlotIntervalMinutes ?? DEFAULT_ONLINE_BOOKING_SLOT_INTERVAL_MINUTES,
    online_booking_capacity: branch.onlineBookingCapacity ?? DEFAULT_ONLINE_BOOKING_CAPACITY,
    online_booking_terms: branch.onlineBookingTerms ?? null,
    schedule: branch.schedule,
    is_active: branch.isActive,
    is_primary: branch.isPrimary,
  }
}

function isMissingOnlineBookingSlugColumnError(error: any): boolean {
  const code = String(error?.code ?? "")
  const details = String(error?.details ?? "").toLowerCase()
  const message = String(error?.message ?? "").toLowerCase()
  return code === "42703" || code === "PGRST204" || details.includes("online_booking_slug") || message.includes("online_booking_slug")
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
  let { data, error } = await supabase
    .from("clinic_branches")
    .insert(mapBranchToInsert(clinicId, branch))
    .select("*")
    .single()

  if (error && isMissingOnlineBookingSlugColumnError(error)) {
    const fallbackPayload = mapBranchToInsert(clinicId, branch)
    delete (fallbackPayload as any).online_booking_slug
    const retry = await supabase
      .from("clinic_branches")
      .insert(fallbackPayload)
      .select("*")
      .single()
    data = retry.data
    error = retry.error
  }

  if (error || !data) throw error ?? new Error("No se pudo crear sucursal")
  return mapBranchRow(data as BranchRow)
}

export async function updateBranchInSupabase(id: string, data: Partial<Branch>): Promise<void> {
  const supabase = getSupabaseClient() as any
  const payload: Record<string, unknown> = {}

  if (data.name !== undefined) payload.name = data.name
  if (data.onlineBookingSlug !== undefined) payload.online_booking_slug = data.onlineBookingSlug || null
  if (data.googleCalendarId !== undefined) payload.google_calendar_id = data.googleCalendarId || null
  if (data.googleCalendarSummary !== undefined) payload.google_calendar_summary = data.googleCalendarSummary || null
  if (data.googleCalendarConnected !== undefined) payload.google_calendar_connected = data.googleCalendarConnected
  if (data.onlineBookingEnabled !== undefined) payload.online_booking_enabled = data.onlineBookingEnabled
  if (data.onlineBookingDepositAmount !== undefined) payload.online_booking_deposit_amount = data.onlineBookingDepositAmount
  if (data.onlineBookingSlotIntervalMinutes !== undefined) payload.online_booking_slot_interval_minutes = data.onlineBookingSlotIntervalMinutes
  if (data.onlineBookingCapacity !== undefined) payload.online_booking_capacity = data.onlineBookingCapacity
  if (data.onlineBookingTerms !== undefined) payload.online_booking_terms = data.onlineBookingTerms || null
  if (data.schedule !== undefined) payload.schedule = data.schedule
  if (data.isActive !== undefined) payload.is_active = data.isActive
  if (data.isPrimary !== undefined) payload.is_primary = data.isPrimary

  if (Object.keys(payload).length === 0) return

  let { error } = await supabase.from("clinic_branches").update(payload).eq("id", id)
  if (error && isMissingOnlineBookingSlugColumnError(error) && "online_booking_slug" in payload) {
    delete payload.online_booking_slug
    const retry = await supabase.from("clinic_branches").update(payload).eq("id", id)
    error = retry.error
  }
  if (error) throw error
}
