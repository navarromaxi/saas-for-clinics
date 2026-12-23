import type { Appointment, Patient, Payment } from "./types"

export const alertLabels = {
  sessions: "Pocas sesiones restantes",
  debt: "Pagos pendientes",
  appointment: "Próximos turnos",
} as const
export type AlertKind = keyof typeof alertLabels
export const defaultTemplates: Record<AlertKind, string> = {
  sessions: "Hola {nombre}, te contactamos de {clinica}. Te quedan {sesiones} sesiones en tus cuponeras. Si querés coordinar la próxima compra, escribinos.",
  debt: "Hola {nombre}, te contactamos de {clinica} por un pago pendiente de {importe}. Si ya lo abonaste, avisanos para revisarlo. ¡Gracias!",
  appointment: "Hola {nombre}, te recordamos tu turno en {clinica} el {fecha} a las {hora}. Si necesitás cambiarlo, escribinos.",
}
export type ClinicAlert = { key: string; kind: AlertKind; patientId: string; name: string; phone: string; values: Record<string, string> }
export function normalizeDocument(value: string) { return value.replace(/[^a-zA-Z0-9]/g, "").toUpperCase() }
export function whatsappPhone(value: string): string | null {
  const clean = value.replace(/[\s().-]/g, "")
  if (/^09\d{7}$/.test(clean)) return `598${clean.slice(1)}`
  const international = clean.startsWith("00") ? clean.slice(2) : clean.startsWith("+") ? clean.slice(1) : clean
  return /^(?:5989\d{7}|[1-9]\d{7,14})$/.test(international) && (clean.startsWith("+") || clean.startsWith("00") || clean.startsWith("598")) ? international : null
}
export function renderAlert(template: string, values: Record<string, string>) {
  return template.replace(/\{([a-z]+)\}/g, (match, key) => values[key] ?? match)
}
export function clinicDate(date = new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Montevideo", year: "numeric", month: "2-digit", day: "2-digit" }).format(date)
}
export function buildClinicAlerts(patients: Patient[], payments: Payment[], appointments: Appointment[], clinicName: string, today: string): ClinicAlert[] {
  const result: ClinicAlert[] = []
  const tomorrow = new Date(`${today}T12:00:00Z`)
  tomorrow.setUTCDate(tomorrow.getUTCDate() + 1)
  const end = tomorrow.toISOString().slice(0, 10)
  for (const patient of patients) {
    if (patient.status !== "activo") continue
    const base = { patientId: patient.id, name: `${patient.firstName} ${patient.lastName}`, phone: patient.phone }
    const values = { nombre: patient.firstName, clinica: clinicName }
    const owned = payments.filter(p => p.patientId === patient.id)
    const packages = owned.filter(p => p.status === "pagado" && p.paymentKind === "cuponera")
    const remaining = packages.reduce((sum, p) => sum + Math.max(0, (p.packageSessionsTotal ?? 0) - new Set(p.linkedSessionIds ?? []).size), 0)
    if (packages.length && remaining <= 2) {
      const version = packages.map(p => `${p.id}:${p.packageSessionsTotal}`).sort().join("|")
      result.push({ ...base, kind: "sessions", key: `sessions:${patient.id}:${version}`, values: { ...values, sesiones: String(remaining) } })
    }
    const debts = owned.filter(p => p.status === "pendiente")
    if (debts.length) {
      const amount = debts.reduce((sum, p) => sum + p.amount, 0)
      result.push({ ...base, kind: "debt", key: `debt:${patient.id}:${debts.map(p => `${p.id}:${p.amount}`).sort().join("|")}`, values: { ...values, importe: amount.toLocaleString("es-UY", { minimumFractionDigits: 2 }) } })
    }
    for (const appointment of appointments.filter(a => a.patientId === patient.id && a.status === "programado" && a.date >= today && a.date <= end)) {
      result.push({ ...base, kind: "appointment", key: `appointment:${appointment.id}:${appointment.date}:${appointment.startTime}`, values: { ...values, fecha: appointment.date.split("-").reverse().join("/"), hora: appointment.startTime.slice(0, 5) } })
    }
  }
  return result
}
