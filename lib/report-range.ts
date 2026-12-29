import { endOfMonth, format, startOfMonth, startOfYear, endOfYear, subMonths } from "date-fns"

export type ReportPeriod = "mes_actual" | "mes_especifico" | "ultimos_6_meses" | "ultimos_12_meses" | "anio_actual" | "personalizado"
export type ReportDateRange = { from: string; to: string }

export function reportDateRange(period: ReportPeriod, month: string, custom: { from?: Date; to?: Date } | undefined, now = new Date()): ReportDateRange {
  let from = startOfMonth(now)
  let to = endOfMonth(now)
  if (period === "mes_especifico" && /^\d{4}-(0[1-9]|1[0-2])$/.test(month)) {
    from = new Date(Number(month.slice(0, 4)), Number(month.slice(5, 7)) - 1, 1)
    to = endOfMonth(from)
  } else if (period === "ultimos_6_meses" || period === "ultimos_12_meses") {
    from = startOfMonth(subMonths(now, period === "ultimos_6_meses" ? 5 : 11))
  } else if (period === "anio_actual") {
    from = startOfYear(now)
    to = endOfYear(now)
  } else if (period === "personalizado" && custom?.from) {
    from = custom.from
    to = custom.to ?? custom.from
  }
  return { from: format(from, "yyyy-MM-dd"), to: format(to, "yyyy-MM-dd") }
}
