import type { SubscriptionPlan } from "./types"

export const BASIC_BRANCH_LIMIT = 2

export function getSubscriptionPlanLabel(plan: SubscriptionPlan): string {
  return plan === "premium" ? "Premium" : "Basico"
}

export function getBranchLimitForPlan(plan: SubscriptionPlan): number | null {
  return plan === "premium" ? null : BASIC_BRANCH_LIMIT
}

export function canUseOnlineBooking(plan: SubscriptionPlan): boolean {
  return plan === "premium"
}
