import type { Clinic } from "@/lib/types"
import { getSupabaseClient } from "./client"

export async function updateClinicInSupabase(clinicId: string, data: Partial<Clinic>): Promise<void> {
  const supabase = getSupabaseClient() as any
  const payload: Record<string, unknown> = {}

  if (data.name !== undefined) payload.name = data.name
  if (data.logo !== undefined) payload.logo_url = data.logo || null

  if (Object.keys(payload).length === 0) return

  let { error } = await supabase.from("clinics").update(payload).eq("id", clinicId)

  if (error && (String(error.code) === "42703" || String(error.message ?? "").toLowerCase().includes("logo_url"))) {
    delete payload.logo_url
    const retry = await supabase.from("clinics").update(payload).eq("id", clinicId)
    error = retry.error
  }

  if (error) throw error
}
