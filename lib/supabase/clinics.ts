import type { Clinic } from "@/lib/types"
import { getSupabaseClient } from "./client"
import { normalizeClinicType } from "@/lib/clinic-specialties"

export async function updateClinicInSupabase(clinicId: string, data: Partial<Clinic>): Promise<void> {
  const supabase = getSupabaseClient() as any
  const payload: Record<string, unknown> = {}

  if (data.name !== undefined) payload.name = data.name
  if (data.logo !== undefined) payload.logo_url = data.logo || null
  if (data.subscriptionPlan !== undefined) payload.subscription_plan = data.subscriptionPlan
  if (data.clinicType !== undefined) payload.clinic_type = normalizeClinicType(data.clinicType)

  if (Object.keys(payload).length === 0) return

  const { error } = await supabase.from("clinics").update(payload).eq("id", clinicId)

  if (error) throw error
}
