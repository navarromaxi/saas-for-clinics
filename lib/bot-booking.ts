// Agenda del bot de WhatsApp: SOLO sobre los turnos de la persona que escribe (celular verificado por WhatsApp).
// Reutiliza las reglas de la reserva online (horarios, intervalo y cupo por sucursal). Sin datos clínicos.
import { createHash } from "node:crypto"
import { normalizeBotPhone, BotConnectorError } from "@/lib/bot-connector"
import { getBookableSlotsForBranch } from "@/lib/online-booking"

type Db = any
export type BookingHooks = { syncGoogle?: (appointmentId: string, action: "upsert" | "delete") => Promise<string> }
const TZ = "America/Montevideo"
const DATE = /^\d{4}-\d{2}-\d{2}$/
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const MAX_OPEN = 3
const clean = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, max) : "")
const hhmm = (t: unknown) => String(t ?? "").slice(0, 5)

function localNow(now: Date) {
  const p = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(now)
  const g = (n: string) => p.find((x) => x.type === n)!.value
  return { date: `${g("year")}-${g("month")}-${g("day")}`, time: `${g("hour")}:${g("minute")}` }
}
const validDay = (v: unknown): v is string => typeof v === "string" && DATE.test(v) && new Date(v + "T00:00:00Z").toISOString().slice(0, 10) === v
const addDays = (d: string, n: number) => new Date(Date.parse(d + "T00:00:00Z") + n * 86400000).toISOString().slice(0, 10)
// Id determinístico: el mismo mensaje reintentado no duplica el turno.
const idFor = (clinicId: string, key: string) => { const h = createHash("sha256").update(`${clinicId}|${key}`).digest("hex"); return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}` }

async function myPatientIds(db: Db, clinicId: string, phone: string): Promise<string[]> {
  const ids: string[] = []
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db.from("patients").select("id,phone").eq("clinic_id", clinicId).order("id").range(from, from + 999)
    if (error) throw error
    for (const p of data ?? []) if (p.phone && normalizeBotPhone(p.phone) === phone) ids.push(p.id)
    if ((data?.length ?? 0) < 1000) break
  }
  if (ids.length > 1) throw new BotConnectorError(409, "ambiguous_patient")
  return ids
}

async function ownAppointments(db: Db, clinicId: string, phone: string, patientIds: string[], fromDate: string) {
  const cols = "id,branch_id,patient_id,date,start_time,end_time,status,requester_phone,google_calendar_id,google_event_id"
  const rows: any[] = []
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db.from("appointments").select(cols).eq("clinic_id", clinicId).gte("date", fromDate).order("date").order("start_time").range(from, from + 999)
    if (error) throw error
    rows.push(...(data ?? []))
    if ((data?.length ?? 0) < 1000) break
  }
  return rows.filter((r) => (r.patient_id && patientIds.includes(r.patient_id)) || (r.requester_phone && normalizeBotPhone(String(r.requester_phone)) === phone))
}
const isOpen = (r: any) => ["programado", "pendiente_confirmacion"].includes(r.status)

async function loadBranch(db: Db, clinicId: string, branchId: unknown) {
  if (typeof branchId !== "string" || !UUID.test(branchId)) throw new BotConnectorError(400, "invalid_branch")
  const { data, error } = await db.from("clinic_branches").select("id,name,schedule,is_active,online_booking_enabled,online_booking_slot_interval_minutes,online_booking_capacity").eq("clinic_id", clinicId).eq("id", branchId).maybeSingle()
  if (error) throw error
  const { data: clinic } = await db.from("clinics").select("subscription_plan").eq("id", clinicId).maybeSingle()
  if (!data || !data.is_active || data.online_booking_enabled !== true || clinic?.subscription_plan === "basic") throw new BotConnectorError(409, "booking_not_available")
  return { id: data.id, name: data.name, isActive: true, isPrimary: false, clinicId, schedule: data.schedule, onlineBookingEnabled: true,
    onlineBookingSlotIntervalMinutes: data.online_booking_slot_interval_minutes != null ? Number(data.online_booking_slot_interval_minutes) : undefined,
    onlineBookingCapacity: data.online_booking_capacity != null ? Number(data.online_booking_capacity) : undefined } as any
}

async function slotsFor(db: Db, clinicId: string, branch: any, date: string, now: Date, ignoreId?: string) {
  const { data, error } = await db.from("appointments").select("id,branch_id,date,start_time,end_time,status").eq("clinic_id", clinicId).eq("branch_id", branch.id).eq("date", date)
  if (error) throw error
  const appts = (data ?? []).filter((a: any) => a.id !== ignoreId).map((a: any) => ({ date: a.date, branchId: a.branch_id, startTime: hhmm(a.start_time), endTime: hhmm(a.end_time), status: a.status }))
  const cur = localNow(now)
  return getBookableSlotsForBranch(branch, date, appts as any).filter((s: any) => s.availableCapacity > 0 && (date > cur.date || (date === cur.date && s.startTime > cur.time)))
}

function checkDate(date: unknown, now: Date): string {
  const cur = localNow(now)
  if (!validDay(date) || date < cur.date || date > addDays(cur.date, 60)) throw new BotConnectorError(400, "invalid_date")
  return date
}
const publicAppt = (r: any) => ({ id: r.id, branchId: r.branch_id, date: r.date, startTime: hhmm(r.start_time), endTime: hhmm(r.end_time), status: r.status })

export async function botBooking(db: Db, clinicId: string, body: any, now = new Date(), hooks: BookingHooks = {}) {
  const phone = typeof body?.phone === "string" ? normalizeBotPhone(body.phone) : null
  if (!phone) throw new BotConnectorError(400, "invalid_phone")
  const args = body?.args && typeof body.args === "object" ? body.args : {}
  const op = body?.operation
  const cur = localNow(now)

  if (op === "availability") {
    const branch = await loadBranch(db, clinicId, args.branchId), date = checkDate(args.date, now)
    const slots = await slotsFor(db, clinicId, branch, date, now)
    return { branchId: branch.id, date, slots: slots.slice(0, 40).map((s: any) => ({ startTime: s.startTime, endTime: s.endTime })) }
  }
  const ids = await myPatientIds(db, clinicId, phone)
  if (op === "my_appointments") {
    const mine = (await ownAppointments(db, clinicId, phone, ids, cur.date)).filter(isOpen).filter((r) => r.date > cur.date || hhmm(r.start_time) >= cur.time)
    return { appointments: mine.slice(0, 10).map(publicAppt) }
  }
  if (op === "book") {
    const key = clean(body?.key, 120); if (!key) throw new BotConnectorError(400, "missing_key")
    const branch = await loadBranch(db, clinicId, args.branchId), date = checkDate(args.date, now)
    const start = clean(args.startTime, 5), end = clean(args.endTime, 5)
    if (!TIME.test(start) || !TIME.test(end)) throw new BotConnectorError(400, "invalid_time")
    const id = idFor(clinicId, key)
    const { data: existing } = await db.from("appointments").select("id,branch_id,date,start_time,end_time,status").eq("clinic_id", clinicId).eq("id", id).maybeSingle()
    if (existing) return { appointment: publicAppt(existing), repeated: true }
    const slot = (await slotsFor(db, clinicId, branch, date, now)).find((s: any) => s.startTime === start && s.endTime === end)
    if (!slot) throw new BotConnectorError(409, "slot_unavailable")
    const mine = (await ownAppointments(db, clinicId, phone, ids, cur.date)).filter(isOpen)
    if (mine.length >= MAX_OPEN) throw new BotConnectorError(409, "too_many_open_appointments")
    if (mine.some((r) => r.date === date && hhmm(r.start_time) < end && hhmm(r.end_time) > start)) throw new BotConnectorError(409, "already_booked_then")
    let who: Record<string, unknown>
    if (ids.length === 1) who = { patient_id: ids[0] }
    else {
      const name = clean(args.name, 80)
      if (name.length < 2) throw new BotConnectorError(400, "name_required")
      const [first, ...rest] = name.split(" ")
      who = { patient_id: null, requester_first_name: first, requester_last_name: rest.join(" ") || "-", requester_phone: phone }
    }
    const settings = await db.from("clinic_bot_settings").select("auto_confirm").eq("clinic_id", clinicId).maybeSingle()
    const auto = settings.data?.auto_confirm === true
    const row = { id, clinic_id: clinicId, branch_id: branch.id, professional_name: null, booking_source: "online", reservation_accepted_terms: false, ...who, date, start_time: start, end_time: end, status: auto ? "programado" : "pendiente_confirmacion", approved_at: auto ? now.toISOString() : null, type: clean(args.type, 60) || "Sesión", notes: "Reservado por WhatsApp" }
    const { error } = await db.from("appointments").insert(row)
    if (error) { if (error.code === "23505") return { appointment: publicAppt(row as any), repeated: true }; throw error }
    const google = auto && hooks.syncGoogle ? await hooks.syncGoogle(id, "upsert") : ""
    return { appointment: publicAppt({ ...row, branch_id: branch.id }), confirmed: auto, google }
  }
  if (op === "cancel" || op === "move") {
    const aid = args.appointmentId
    if (typeof aid !== "string" || !UUID.test(aid)) throw new BotConnectorError(400, "invalid_appointment")
    const own = (await ownAppointments(db, clinicId, phone, ids, cur.date)).find((r) => r.id === aid && isOpen(r))
    if (!own) throw new BotConnectorError(404, "appointment_not_found")
    if (op === "cancel") {
      const { error } = await db.from("appointments").update({ status: "cancelado" }).eq("clinic_id", clinicId).eq("id", aid)
      if (error) throw error
      const google = own.google_event_id && hooks.syncGoogle ? await hooks.syncGoogle(aid, "delete") : ""
      return { cancelled: true, google }
    }
    const branch = await loadBranch(db, clinicId, own.branch_id), date = checkDate(args.date, now)
    const start = clean(args.startTime, 5), end = clean(args.endTime, 5)
    if (!TIME.test(start) || !TIME.test(end)) throw new BotConnectorError(400, "invalid_time")
    if (!(await slotsFor(db, clinicId, branch, date, now, aid)).some((s: any) => s.startTime === start && s.endTime === end)) throw new BotConnectorError(409, "slot_unavailable")
    const { error } = await db.from("appointments").update({ date, start_time: start, end_time: end }).eq("clinic_id", clinicId).eq("id", aid)
    if (error) throw error
    const google = own.status === "programado" && hooks.syncGoogle ? await hooks.syncGoogle(aid, "upsert") : ""
    return { appointment: publicAppt({ ...own, date, start_time: start, end_time: end }), google }
  }
  if (op === "waitlist") {
    const key = clean(body?.key, 120); if (!key) throw new BotConnectorError(400, "missing_key")
    const reason = clean(args.reason, 200); if (!reason) throw new BotConnectorError(400, "reason_required")
    const DAYS = ["lunes", "martes", "miércoles", "jueves", "viernes", "sábado", "domingo"]
    const days = (Array.isArray(args.days) ? args.days : []).map((d: unknown) => DAYS.find((x) => x.normalize("NFD").replace(/[\u0300-\u036f]/g, "") === String(d).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase())).filter(Boolean)
    if (!days.length) throw new BotConnectorError(400, "days_required")
    const name = clean(args.name, 80)
    if (!ids.length && name.length < 2) throw new BotConnectorError(400, "name_required")
    const id = idFor(clinicId, key)
    const { error } = await db.from("waiting_list_entries").insert({ id, clinic_id: clinicId, patient_id: ids[0] ?? null, contact_name: ids.length ? null : name, contact_phone: ids.length ? null : phone, reason, priority: "media", preferred_days: days, preferred_time: clean(args.time, 40) || "cualquier horario", status: "esperando", notes: "Anotado por WhatsApp" })
    if (error && error.code !== "23505") throw error
    return { saved: true }
  }
  throw new BotConnectorError(400, "unknown_operation")
}
