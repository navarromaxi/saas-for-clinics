import type { BillingPlan } from "./types"
import { DEFAULT_DENTAL_BILLING_PLANS } from "./dental-plan-catalog"

export function missingDentalPlans(plans: BillingPlan[]) {
  const names = new Set(plans.map((plan) => plan.name.trim().toLowerCase()))
  return DEFAULT_DENTAL_BILLING_PLANS.filter((plan) => !names.has(plan.name.trim().toLowerCase()))
}

export function initializeLocalDentalPlans(plans: BillingPlan[], clinicId: string): BillingPlan[] {
  const today = new Date().toISOString().slice(0, 10)
  return [...plans, ...missingDentalPlans(plans).map((plan) => ({
    ...plan, id: crypto.randomUUID(), clinicId, createdAt: today, updatedAt: today,
  }))]
}
