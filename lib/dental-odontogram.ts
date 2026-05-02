import type { DentalToothRecord, DentalToothStatus } from "@/lib/types"

export const DENTAL_ODONTOGRAM_ROWS = [
  ["18", "17", "16", "15", "14", "13", "12", "11"],
  ["21", "22", "23", "24", "25", "26", "27", "28"],
  ["48", "47", "46", "45", "44", "43", "42", "41"],
  ["31", "32", "33", "34", "35", "36", "37", "38"],
] as const

export const DENTAL_TOOTH_STATUS_OPTIONS: Array<{
  value: DentalToothStatus
  label: string
  badgeClassName: string
}> = [
  { value: "sana", label: "Sana", badgeClassName: "border-emerald-200 bg-emerald-50 text-emerald-700" },
  { value: "caries", label: "Caries", badgeClassName: "border-rose-200 bg-rose-50 text-rose-700" },
  { value: "restauracion", label: "Restauración", badgeClassName: "border-sky-200 bg-sky-50 text-sky-700" },
  { value: "ausente", label: "Ausente", badgeClassName: "border-slate-200 bg-slate-100 text-slate-700" },
  { value: "implante", label: "Implante", badgeClassName: "border-violet-200 bg-violet-50 text-violet-700" },
  { value: "endodoncia", label: "Endodoncia", badgeClassName: "border-amber-200 bg-amber-50 text-amber-700" },
  { value: "corona", label: "Corona", badgeClassName: "border-orange-200 bg-orange-50 text-orange-700" },
]

export function getDentalToothStatusMeta(status?: DentalToothStatus) {
  return DENTAL_TOOTH_STATUS_OPTIONS.find((option) => option.value === status)
}

export function normalizeDentalOdontogram(records: DentalToothRecord[] | undefined) {
  if (!Array.isArray(records)) return []

  return records
    .filter((record) => record && typeof record.tooth === "string" && typeof record.status === "string")
    .map((record) => ({
      tooth: record.tooth,
      status: record.status,
      notes: record.notes?.trim() || undefined,
    }))
    .sort((a, b) => a.tooth.localeCompare(b.tooth))
}

export function summarizeDentalOdontogram(records: DentalToothRecord[] | undefined) {
  const normalized = normalizeDentalOdontogram(records)
  if (normalized.length === 0) return ""

  return DENTAL_TOOTH_STATUS_OPTIONS
    .map((option) => {
      const teeth = normalized.filter((record) => record.status === option.value).map((record) => record.tooth)
      return teeth.length > 0 ? `${option.label}: ${teeth.join(", ")}` : null
    })
    .filter(Boolean)
    .join("\n")
}
