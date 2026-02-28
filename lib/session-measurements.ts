import type { Session, SessionMeasurement } from "./types"

export type SessionMeasurementWithComparison = SessionMeasurement & {
  previousValue?: number
  previousSessionDate?: string
  delta?: number
}

export function formatMeasurementKey(measurement: SessionMeasurement) {
  return `${measurement.joint.trim().toLowerCase()}::${measurement.movement.trim().toLowerCase()}::${measurement.side}`
}

export function getMeasurementComparisonsBySession(sessions: Session[]) {
  const map = new Map<string, SessionMeasurementWithComparison[]>()
  const previousByKey = new Map<string, { valueDegrees: number; date: string }>()
  const sorted = [...sessions].sort((a, b) => a.date.localeCompare(b.date))

  for (const session of sorted) {
    const comparisons = (session.measurements ?? []).map((measurement) => {
      const key = formatMeasurementKey(measurement)
      const previous = previousByKey.get(key)
      const enriched: SessionMeasurementWithComparison = {
        ...measurement,
        previousValue: previous?.valueDegrees,
        previousSessionDate: previous?.date,
        delta: previous ? measurement.valueDegrees - previous.valueDegrees : undefined,
      }

      previousByKey.set(key, { valueDegrees: measurement.valueDegrees, date: session.date })
      return enriched
    })

    map.set(session.id, comparisons)
  }

  return map
}

export function formatMeasurementLabel(measurement: Pick<SessionMeasurement, "joint" | "movement" | "side">) {
  return `${measurement.joint} - ${measurement.movement} (${measurement.side})`
}
