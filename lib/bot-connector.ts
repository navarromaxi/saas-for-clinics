import { timingSafeEqual } from "node:crypto"
import type { getServiceRoleSupabaseClient } from "@/lib/supabase/server"

type Database = ReturnType<typeof getServiceRoleSupabaseClient>
type Contact = { address: string | null; phone: string | null }
type BotSettings = Contact & { enabled: boolean; branch_contacts: unknown }
type BranchRow = { id: string; name: string; schedule: unknown; online_booking_enabled: boolean }
type PatientRow = { id: string; first_name: string; last_name: string; phone: string | null }
type AppointmentRow = { date: string; start_time: string; end_time: string }
type PlanRow = { id: string; name: string; price: number | string; session_count: number | null }

export class BotConnectorError extends Error {
  constructor(public status: number, public code: string) { super(code) }
}

export function authorizedBot(header: string | null, secret: string | undefined): boolean {
  if (!secret?.trim()) return false
  const supplied = header?.match(/^Bearer (\S+)$/i)?.[1]
  if (!supplied) return false
  const actual = Buffer.from(supplied, "utf8")
  const expected = Buffer.from(secret, "utf8")
  return actual.length === expected.length && timingSafeEqual(actual, expected)
}

export function normalizeBotPhone(phone: string): string | null {
  if (phone.length > 40 || !/^[+\d\s().-]+$/.test(phone)) return null
  let normalized = phone.replace(/[\s().-]/g, "")
  if (normalized.startsWith("00")) normalized = `+${normalized.slice(2)}`
  if (/^09\d{7}$/.test(normalized)) normalized = `598${normalized.slice(1)}`
  else if (/^[249]\d{7}$/.test(normalized)) normalized = `598${normalized}`
  return /^\+?[1-9]\d{7,14}$/.test(normalized) ? normalized.replace(/^\+/, "") : null
}

function optionalText(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null
}

function branchContact(settings: BotSettings, branchId: string): Contact {
  const contacts = settings.branch_contacts
  if (!contacts || typeof contacts !== "object" || Array.isArray(contacts)) return { address: null, phone: null }
  const value = (contacts as Record<string, unknown>)[branchId]
  if (!value || typeof value !== "object" || Array.isArray(value)) return { address: null, phone: null }
  const data = value as Record<string, unknown>
  return { address: optionalText(data.address), phone: optionalText(data.phone) }
}

// Emit only supported weekday/time fields, even if the source JSON contains extra information.
function publicSchedule(value: unknown) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null
  const days = ["lunes", "martes", "miercoles", "jueves", "viernes", "sabado", "domingo"]
  const result: Record<string, { enabled: boolean; start: string | null; end: string | null }> = {}
  const time = (input: unknown) => typeof input === "string" && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(input) ? input : null
  for (const day of days) {
    const raw = (value as Record<string, unknown>)[day]
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) continue
    const entry = raw as Record<string, unknown>
    result[day] = { enabled: entry.enabled === true, start: time(entry.start), end: time(entry.end) }
  }
  return Object.keys(result).length ? result : null
}

async function activeRows<T>(db: Database, table: string, columns: string, clinicId: string): Promise<T[]> {
  const rows: T[] = []
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db.from(table).select(columns).eq("clinic_id", clinicId)
      .eq("is_active", true).order("id").range(from, from + 999)
    if (error) throw error
    rows.push(...(data ?? []) as unknown as T[])
    if ((data?.length ?? 0) < 1000) return rows
  }
}

function localNow(now: Date) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Montevideo", year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
  }).formatToParts(now)
  const part = (name: Intl.DateTimeFormatPartTypes) => parts.find(p => p.type === name)!.value
  return { date: `${part("year")}-${part("month")}-${part("day")}`, time: `${part("hour")}:${part("minute")}:${part("second")}` }
}

async function findPatient(db: Database, clinicId: string, phone: string, now: Date) {
  const normalized = normalizeBotPhone(phone)
  if (!normalized) throw new BotConnectorError(400, "invalid_phone")
  let match: PatientRow | null = null
  // Existing phone values are not normalized. Scan minimal columns, always within this clinic.
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db.from("patients").select("id,first_name,last_name,phone")
      .eq("clinic_id", clinicId).order("id").range(from, from + 999)
    if (error) throw error
    for (const patient of (data ?? []) as PatientRow[]) {
      if (!patient.phone || normalizeBotPhone(patient.phone) !== normalized) continue
      if (match) throw new BotConnectorError(409, "ambiguous_patient")
      match = patient
    }
    if ((data?.length ?? 0) < 1000) break
  }
  if (!match) return { patient: null }
  const current = localNow(now)
  let nextAppointment: AppointmentRow | null = null
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db.from("appointments").select("date,start_time,end_time")
      .eq("clinic_id", clinicId).eq("patient_id", match.id).eq("status", "programado")
      .gte("date", current.date).order("date").order("start_time").order("id").range(from, from + 999)
    if (error) throw error
    nextAppointment = ((data ?? []) as AppointmentRow[]).find(a => a.date > current.date || a.start_time >= current.time) ?? null
    if (nextAppointment || (data?.length ?? 0) < 1000) break
  }
  const debt = await db.from("payments").select("id")
    .eq("clinic_id", clinicId).eq("patient_id", match.id).eq("status", "pendiente").gt("amount", 0).limit(1)
  if (debt.error) throw debt.error
  return { patient: {
    name: `${match.first_name} ${match.last_name}`.trim(),
    nextAppointment: nextAppointment ? { date: nextAppointment.date, startTime: nextAppointment.start_time, endTime: nextAppointment.end_time } : null,
    hasDebt: Boolean(debt.data?.length),
  } }
}

export async function readBotConnector(db: Database, clinicId: string, phone?: string, now = new Date()) {
  const settingsResult = await db.from("clinic_bot_settings").select("enabled,address,phone,branch_contacts").eq("clinic_id", clinicId).maybeSingle()
  // Missing migration or row must never expose data. Other database errors remain 503.
  if (settingsResult.error) {
    if (["42P01", "PGRST205"].includes(settingsResult.error.code)) throw new BotConnectorError(403, "connector_disabled")
    throw settingsResult.error
  }
  const settings = settingsResult.data as BotSettings | null
  if (!settings || settings.enabled !== true) throw new BotConnectorError(403, "connector_disabled")
  if (phone !== undefined) return findPatient(db, clinicId, phone, now)

  // Agenda del bot: columnas opcionales (migración 20261229). Si no existen, queda desactivada.
  const flags = await db.from("clinic_bot_settings").select("allow_booking,auto_confirm").eq("clinic_id", clinicId).maybeSingle()
  const booking = { enabled: !flags.error && (flags.data as any)?.allow_booking === true, autoConfirm: !flags.error && (flags.data as any)?.auto_confirm === true }
  const [clinic, branches, plans, qr] = await Promise.all([
    db.from("clinics").select("id,name,subscription_plan").eq("id", clinicId).maybeSingle(),
    activeRows<BranchRow>(db, "clinic_branches", "id,name,schedule,online_booking_enabled", clinicId),
    activeRows<PlanRow>(db, "billing_plans", "id,name,price,session_count", clinicId),
    db.from("clinic_admin_settings").select("enrollment_enabled,payments_enabled").eq("clinic_id", clinicId).maybeSingle(),
  ])
  if (clinic.error) throw clinic.error
  if (!clinic.data) throw new BotConnectorError(404, "clinic_not_found")
  // QR is optional: an older clinic without its migration exposes no QR links.
  if (qr.error && !["42P01", "PGRST205"].includes(qr.error.code)) throw qr.error
  const publicBranches = branches.map(branch => ({ id: branch.id, name: branch.name, ...branchContact(settings, branch.id), schedule: publicSchedule(branch.schedule) }))
  const links: { enrollment?: string; payment?: string; reservations: { branchId: string; url: string }[] } = { reservations: [] }
  if (!qr.error && qr.data?.enrollment_enabled === true) links.enrollment = `/alta-paciente/${clinicId}`
  if (!qr.error && qr.data?.payments_enabled === true) links.payment = `/nuevo-pago/${clinicId}`
  if (clinic.data.subscription_plan !== "basic") {
    links.reservations = branches.filter(b => b.online_booking_enabled === true).map(b => ({ branchId: b.id, url: `/reservas/${b.id}` }))
  }
  return {
    clinic: { name: clinic.data.name, address: optionalText(settings.address), phone: optionalText(settings.phone), schedules: publicBranches.map(b => ({ branchId: b.id, schedule: b.schedule })) },
    branches: publicBranches,
    plans: plans.map(p => {
      const price = Number(p.price)
      if (!Number.isFinite(price) || price <= 0) throw new Error("invalid_plan_price")
      return { id: p.id, name: p.name, price, sessionCount: p.session_count }
    }),
    links,
    booking,
  }
}
