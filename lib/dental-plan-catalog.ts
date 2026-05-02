import type { BillingPlan, DentalTreatmentScope } from "@/lib/types"

export const DENTAL_TREATMENT_SCOPE_OPTIONS: Array<{ value: DentalTreatmentScope; label: string }> = [
  { value: "pieza", label: "Por pieza" },
  { value: "cuadrante", label: "Por cuadrante" },
  { value: "arcada", label: "Por arcada" },
  { value: "general", label: "General" },
]

export function getDentalScopeLabel(scope?: DentalTreatmentScope) {
  return DENTAL_TREATMENT_SCOPE_OPTIONS.find((option) => option.value === scope)?.label ?? "General"
}

export function normalizeDentalPlanScope(plan: BillingPlan) {
  return plan.dentalScope ?? "general"
}

export function planRequiresTooth(plan: BillingPlan | undefined) {
  if (!plan) return false
  if (typeof plan.dentalRequiresTooth === "boolean") return plan.dentalRequiresTooth
  return normalizeDentalPlanScope(plan) === "pieza"
}
