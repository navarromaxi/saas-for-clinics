import type { BillingPlan } from "@/lib/types"
import { getSupabaseClient } from "./client"
import { missingDentalPlans } from "../default-billing-plans"

export async function ensureDentalBillingPlansInSupabase(clinicId: string): Promise<BillingPlan[]> {
  const plans = await fetchBillingPlansFromSupabase(clinicId)
  for (const plan of missingDentalPlans(plans)) {
    plans.push(await createBillingPlanInSupabase(clinicId, plan))
  }
  return plans
}

function isMissingDentalPlanColumnError(error: any): boolean {
  const code = String(error?.code ?? "")
  const details = String(error?.details ?? "").toLowerCase()
  const message = String(error?.message ?? "").toLowerCase()
  return (
    code === "42703" ||
    code === "PGRST204" ||
    details.includes("dental_category") ||
    message.includes("dental_category") ||
    details.includes("dental_scope") ||
    message.includes("dental_scope") ||
    details.includes("dental_requires_tooth") ||
    message.includes("dental_requires_tooth")
  )
}

type BillingPlanRow = {
  id: string
  clinic_id: string
  name: string
  plan_type: BillingPlan["planType"]
  price: number
  session_count: number | null
  description: string | null
  dental_category?: string | null
  dental_scope?: BillingPlan["dentalScope"] | null
  dental_requires_tooth?: boolean | null
  is_active: boolean
  created_at: string
  updated_at: string
}

function mapRow(row: BillingPlanRow): BillingPlan {
  return {
    id: row.id,
    clinicId: row.clinic_id,
    name: row.name,
    planType: row.plan_type,
    price: row.price,
    sessionCount: row.session_count ?? undefined,
    description: row.description ?? "",
    dentalCategory: row.dental_category ?? "",
    dentalScope: row.dental_scope ?? undefined,
    dentalRequiresTooth: row.dental_requires_tooth ?? undefined,
    isActive: row.is_active,
    createdAt: row.created_at.slice(0, 10),
    updatedAt: row.updated_at.slice(0, 10),
  }
}

function mapInsert(clinicId: string, plan: Omit<BillingPlan, "id" | "clinicId" | "createdAt" | "updatedAt">) {
  return {
    clinic_id: clinicId,
    name: plan.name,
    plan_type: plan.planType,
    price: plan.price,
    session_count: plan.sessionCount ?? null,
    description: plan.description?.trim() || null,
    dental_category: plan.dentalCategory?.trim() || null,
    dental_scope: plan.dentalScope ?? null,
    dental_requires_tooth: plan.dentalRequiresTooth ?? null,
    is_active: plan.isActive,
  }
}

export async function fetchBillingPlansFromSupabase(clinicId: string): Promise<BillingPlan[]> {
  const supabase = getSupabaseClient() as any
  const { data, error } = await supabase
    .from("billing_plans")
    .select("*")
    .eq("clinic_id", clinicId)
    .order("is_active", { ascending: false })
    .order("name", { ascending: true })

  if (error) {
    if (String(error.code ?? "") === "PGRST205") return []
    throw error
  }

  return (data ?? []).map((row: BillingPlanRow) => mapRow(row))
}

export async function createBillingPlanInSupabase(
  clinicId: string,
  plan: Omit<BillingPlan, "id" | "clinicId" | "createdAt" | "updatedAt">,
): Promise<BillingPlan> {
  const supabase = getSupabaseClient() as any
  let { data, error } = await supabase
    .from("billing_plans")
    .insert(mapInsert(clinicId, plan))
    .select("*")
    .single()

  if (error && isMissingDentalPlanColumnError(error)) {
    const fallbackPayload = mapInsert(clinicId, plan)
    delete (fallbackPayload as any).dental_category
    delete (fallbackPayload as any).dental_scope
    delete (fallbackPayload as any).dental_requires_tooth
    const retry = await supabase.from("billing_plans").insert(fallbackPayload).select("*").single()
    data = retry.data
    error = retry.error
  }

  if (error || !data) throw error ?? new Error("No se pudo crear plan")
  return mapRow(data as BillingPlanRow)
}

export async function updateBillingPlanInSupabase(id: string, data: Partial<BillingPlan>): Promise<void> {
  const supabase = getSupabaseClient() as any
  const payload: Record<string, unknown> = {}
  if (data.name !== undefined) payload.name = data.name
  if (data.planType !== undefined) payload.plan_type = data.planType
  if (data.price !== undefined) payload.price = data.price
  if (data.sessionCount !== undefined) payload.session_count = data.sessionCount ?? null
  if (data.description !== undefined) payload.description = data.description?.trim() || null
  if (data.dentalCategory !== undefined) payload.dental_category = data.dentalCategory?.trim() || null
  if (data.dentalScope !== undefined) payload.dental_scope = data.dentalScope ?? null
  if (data.dentalRequiresTooth !== undefined) payload.dental_requires_tooth = data.dentalRequiresTooth
  if (data.isActive !== undefined) payload.is_active = data.isActive

  if (Object.keys(payload).length === 0) return

  let { error } = await supabase.from("billing_plans").update(payload).eq("id", id)
  if (
    error &&
    isMissingDentalPlanColumnError(error) &&
    ("dental_category" in payload || "dental_scope" in payload || "dental_requires_tooth" in payload)
  ) {
    delete payload.dental_category
    delete payload.dental_scope
    delete payload.dental_requires_tooth
    const retry = await supabase.from("billing_plans").update(payload).eq("id", id)
    error = retry.error
  }
  if (error) throw error
}

export async function deleteBillingPlanInSupabase(id: string): Promise<void> {
  const supabase = getSupabaseClient() as any
  const { error } = await supabase.from("billing_plans").delete().eq("id", id)
  if (error) throw error
}
