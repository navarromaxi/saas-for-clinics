import type { BillingPlan, DentalTreatmentRecord, DentalTreatmentStatus } from "@/lib/types"

export const DENTAL_TREATMENT_STATUS_OPTIONS: Array<{
  value: DentalTreatmentStatus
  label: string
  badgeClassName: string
}> = [
  { value: "presupuestado", label: "Presupuestado", badgeClassName: "border-sky-200 bg-sky-50 text-sky-700" },
  { value: "cancelado", label: "Cancelado", badgeClassName: "border-rose-200 bg-rose-50 text-rose-700" },
]

export function getDentalTreatmentStatusMeta(status: DentalTreatmentStatus) {
  return DENTAL_TREATMENT_STATUS_OPTIONS.find((option) => option.value === status)
}

export function normalizeDentalTreatments(records: DentalTreatmentRecord[] | undefined) {
  if (!Array.isArray(records)) return []

  return records
    .filter((record) => record && typeof record.id === "string" && typeof record.planName === "string")
    .map((record): DentalTreatmentRecord => ({
      ...record,
      status: record.status === "cancelado" ? "cancelado" : "presupuestado",
      notes: record.notes?.trim() || undefined,
      tooth: record.tooth?.trim() || undefined,
      createdAt: record.createdAt || new Date().toISOString().slice(0, 10),
      amount: Number(record.amount) || 0,
    }))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
}

export function getDentalTreatmentBudgetTotal(records: DentalTreatmentRecord[] | undefined) {
  return normalizeDentalTreatments(records)
    .filter((record) => record.status !== "cancelado")
    .reduce((sum, record) => sum + record.amount, 0)
}

export function createDentalTreatmentFromPlan(plan: BillingPlan | undefined): Omit<DentalTreatmentRecord, "id" | "createdAt"> {
  return {
    planId: plan?.id,
    planName: plan?.name || "",
    tooth: undefined,
    status: "presupuestado",
    amount: plan?.price || 0,
    notes: plan?.description || "",
  }
}
