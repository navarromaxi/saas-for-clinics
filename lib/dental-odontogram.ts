import type { DentalToothRecord, DentalToothStatus, DentalToothSurface } from "@/lib/types"

export const DENTAL_ODONTOGRAM_ROWS = [
  ["18", "17", "16", "15", "14", "13", "12", "11"],
  ["21", "22", "23", "24", "25", "26", "27", "28"],
  ["48", "47", "46", "45", "44", "43", "42", "41"],
  ["31", "32", "33", "34", "35", "36", "37", "38"],
] as const

export const DENTAL_ODONTOGRAM_CHILD_ROWS = [
  ["55", "54", "53", "52", "51"],
  ["61", "62", "63", "64", "65"],
  ["85", "84", "83", "82", "81"],
  ["71", "72", "73", "74", "75"],
] as const

export const DENTAL_TOOTH_SURFACE_OPTIONS: Array<{
  value: DentalToothSurface
  label: string
  shortLabel: string
}> = [
  { value: "vestibular", label: "Vestibular", shortLabel: "V" },
  { value: "lingual", label: "Lingual", shortLabel: "L" },
  { value: "mesial", label: "Mesial", shortLabel: "M" },
  { value: "distal", label: "Distal", shortLabel: "D" },
  { value: "oclusal", label: "Oclusal / Incisal", shortLabel: "O" },
]

export const DENTAL_TOOTH_STATUS_OPTIONS: Array<{
  value: DentalToothStatus
  label: string
  badgeClassName: string
  fillColor: string
  strokeColor: string
  textColor: string
}> = [
  {
    value: "sana",
    label: "Sana",
    badgeClassName: "border-emerald-200 bg-emerald-50 text-emerald-700",
    fillColor: "#dcfce7",
    strokeColor: "#16a34a",
    textColor: "#166534",
  },
  {
    value: "caries",
    label: "Caries",
    badgeClassName: "border-rose-200 bg-rose-50 text-rose-700",
    fillColor: "#ffe4e6",
    strokeColor: "#e11d48",
    textColor: "#be123c",
  },
  {
    value: "restauracion",
    label: "Restauracion",
    badgeClassName: "border-sky-200 bg-sky-50 text-sky-700",
    fillColor: "#e0f2fe",
    strokeColor: "#0284c7",
    textColor: "#0369a1",
  },
  {
    value: "ausente",
    label: "Ausente",
    badgeClassName: "border-slate-200 bg-slate-100 text-slate-700",
    fillColor: "#e2e8f0",
    strokeColor: "#64748b",
    textColor: "#475569",
  },
  {
    value: "implante",
    label: "Implante",
    badgeClassName: "border-violet-200 bg-violet-50 text-violet-700",
    fillColor: "#ede9fe",
    strokeColor: "#7c3aed",
    textColor: "#6d28d9",
  },
  {
    value: "endodoncia",
    label: "Endodoncia",
    badgeClassName: "border-amber-200 bg-amber-50 text-amber-700",
    fillColor: "#fef3c7",
    strokeColor: "#d97706",
    textColor: "#b45309",
  },
  {
    value: "corona",
    label: "Corona",
    badgeClassName: "border-orange-200 bg-orange-50 text-orange-700",
    fillColor: "#ffedd5",
    strokeColor: "#ea580c",
    textColor: "#c2410c",
  },
  {
    value: "otro",
    label: "Otro",
    badgeClassName: "border-zinc-200 bg-zinc-50 text-zinc-700",
    fillColor: "#f4f4f5",
    strokeColor: "#52525b",
    textColor: "#3f3f46",
  },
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
      customStatusLabel:
        record.status === "otro" && typeof record.customStatusLabel === "string" && record.customStatusLabel.trim()
          ? record.customStatusLabel.trim()
          : undefined,
      surfaces: Array.isArray(record.surfaces)
        ? DENTAL_TOOTH_SURFACE_OPTIONS
            .map((option) => option.value)
            .filter((surface) => record.surfaces?.includes(surface))
        : undefined,
      notes: record.notes?.trim() || undefined,
    }))
    .sort((a, b) => a.tooth.localeCompare(b.tooth))
}

export function buildConsultationOdontogramBase(records: DentalToothRecord[] | undefined) {
  return normalizeDentalOdontogram(records).map((record) => ({
    tooth: record.tooth,
    status: record.status,
    customStatusLabel: record.customStatusLabel,
    surfaces: record.surfaces,
  }))
}

export function formatDentalToothRecord(record: DentalToothRecord) {
  const surfaces = Array.isArray(record.surfaces) && record.surfaces.length > 0
    ? ` (${record.surfaces
        .map((surface) => DENTAL_TOOTH_SURFACE_OPTIONS.find((option) => option.value === surface)?.shortLabel ?? surface)
        .join("/")})`
    : ""

  return `${record.tooth}${surfaces}`
}

export function getDentalToothStatusDisplayLabel(record: Pick<DentalToothRecord, "status" | "customStatusLabel">) {
  if (record.status === "otro") {
    return record.customStatusLabel?.trim() || "Otro"
  }

  return getDentalToothStatusMeta(record.status)?.label ?? record.status
}

export function summarizeDentalOdontogram(records: DentalToothRecord[] | undefined) {
  const normalized = normalizeDentalOdontogram(records)
  if (normalized.length === 0) return ""

  const grouped = new Map<string, string[]>()

  for (const record of normalized) {
    const label = getDentalToothStatusDisplayLabel(record)
    const current = grouped.get(label) ?? []
    current.push(formatDentalToothRecord(record))
    grouped.set(label, current)
  }

  return Array.from(grouped.entries())
    .map(([label, teeth]) => `${label}: ${teeth.join(", ")}`)
    .join("\n")
}
