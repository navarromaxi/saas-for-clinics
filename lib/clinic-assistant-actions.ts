// Cargas del asistente virtual: la IA solo PROPONE; el servidor valida, firma la propuesta (15 min) y
// recién ejecuta cuando la persona aprieta "Confirmar". Todo acotado a la clínica ya autorizada.
// No toca datos clínicos: solo altas administrativas (paciente, turno, pago).
import { createHash, createHmac, randomUUID, timingSafeEqual } from "node:crypto"
import type { SupabaseClient } from "@supabase/supabase-js"

const DATE = /^\d{4}-\d{2}-\d{2}$/
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
const TIMEZONE = "America/Montevideo"
const TTL = 15 * 60 * 1000
const METHODS = ["efectivo", "tarjeta", "transferencia", "seguro"]
const STATUSES = ["programado", "realizado", "cancelado", "no_asistio"]
const today = (now: number) => new Intl.DateTimeFormat("en-CA", { timeZone: TIMEZONE, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(now))
const clean = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, max) : "")
const norm = (v: unknown) => String(v ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim()
const digits = (v: unknown) => String(v ?? "").replace(/\D/g, "")
const money = (n: number) => "$" + Math.round(n).toLocaleString("es-UY")
const validDay = (v: unknown): v is string => typeof v === "string" && DATE.test(v) && !Number.isNaN(Date.parse(v + "T00:00:00Z")) && new Date(v + "T00:00:00Z").toISOString().slice(0, 10) === v
const minutes = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5))
const hm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`
const pname = (p: any) => `${p.first_name ?? ""} ${p.last_name ?? ""}`.trim()
const fail = (error: string) => ({ ok: false as const, error })

export type Proposal = { ok: true; summary: string; token: string } | { ok: false; error: string }

function key() {
  const secret = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!secret) throw new Error("not_configured")
  return createHash("sha256").update("clinic-assistant-actions|" + secret).digest()
}
const sign = (body: string) => createHmac("sha256", key()).update(body).digest("base64url")
export function makeToken(payload: Record<string, unknown>) { const body = Buffer.from(JSON.stringify(payload)).toString("base64url"); return `${body}.${sign(body)}` }
export function readToken(token: unknown): any | null {
  if (typeof token !== "string" || token.length > 6000) return null
  const [body, sig, extra] = token.split(".")
  if (!body || !sig || extra !== undefined) return null
  const a = Buffer.from(sig), b = Buffer.from(sign(body))
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null
  try { return JSON.parse(Buffer.from(body, "base64url").toString("utf8")) } catch { return null }
}

async function getPatient(db: SupabaseClient, clinicId: string, id: unknown) {
  if (typeof id !== "string" || !UUID.test(id)) return null
  const { data } = await db.from("patients").select("id, first_name, last_name, status").eq("clinic_id", clinicId).eq("id", id).maybeSingle()
  return data as any
}

// Sucursal: si la clínica tiene una sola activa se usa esa; si tiene varias hay que indicar cuál.
async function resolveBranch(db: SupabaseClient, clinicId: string, name: unknown, required: boolean) {
  const { data, error } = await db.from("clinic_branches").select("id, name, is_active").eq("clinic_id", clinicId)
  if (error) return { error: "No pude leer las sucursales." }
  const active = (data ?? []).filter((b: any) => b.is_active)
  const wanted = norm(name)
  if (wanted) {
    const hit = active.filter((b: any) => norm(b.name) === wanted || norm(b.name).includes(wanted))
    if (hit.length === 1) return { id: hit[0].id as string, name: hit[0].name as string }
    return { error: `No encontré esa sucursal. Las activas son: ${active.map((b: any) => b.name).join(", ") || "ninguna"}.` }
  }
  if (active.length === 1) return { id: active[0].id as string, name: active[0].name as string }
  if (active.length > 1 && required) return { error: `La clínica tiene varias sucursales (${active.map((b: any) => b.name).join(", ")}). Preguntá en cuál.` }
  return { id: null as string | null, name: "" }
}

async function resolveProfessional(db: SupabaseClient, clinicId: string, name: unknown) {
  const wanted = norm(name)
  if (!wanted) return { name: null as string | null }
  const { data, error } = await db.from("professionals").select("first_name, last_name, is_active").eq("clinic_id", clinicId)
  if (error) return { error: "No pude leer los profesionales." }
  const active = (data ?? []).filter((p: any) => p.is_active !== false)
  const tokens = wanted.split(" ")
  const hit = active.filter((p: any) => tokens.every((t) => norm(pname(p)).includes(t)))
  if (hit.length === 1) return { name: pname(hit[0]) }
  return { error: hit.length > 1 ? `Hay varios profesionales que coinciden: ${hit.map(pname).join(", ")}. Preguntá cuál.` : `No encontré a ese profesional. Los activos son: ${active.map(pname).join(", ") || "ninguno"}.` }
}

async function overlapping(db: SupabaseClient, clinicId: string, date: string, start: string, end: string, professional: string | null) {
  const { data } = await db.from("appointments").select("start_time, end_time, status, professional_name").eq("clinic_id", clinicId).eq("date", date)
  return (data ?? []).filter((r: any) => !["cancelado", "no_asistio"].includes(r.status) && r.professional_name && r.professional_name === professional && minutes(String(r.start_time)) < minutes(end) && minutes(String(r.end_time)) > minutes(start))
}

async function isDental(db: SupabaseClient, clinicId: string) {
  const { data } = await db.from("clinics").select("clinic_type").eq("id", clinicId).maybeSingle()
  return (data as any)?.clinic_type === "dental"
}

function paymentFields(a: any) {
  const method = clean(a?.method, 20)
  if (!METHODS.includes(method)) return { error: "Falta el medio de pago: efectivo, tarjeta, transferencia o seguro." }
  let cardType: string | null = null, cardBrand: string | null = null
  if (method === "tarjeta") {
    cardType = ["credito", "debito", "otra"].includes(clean(a?.cardType, 10)) ? clean(a.cardType, 10) : null
    if (!cardType) return { error: "Si es con tarjeta, falta aclarar si es crédito o débito." }
    cardBrand = clean(a?.cardBrand, 30) || null
  }
  return { method, cardType, cardBrand }
}

// ---------- Propuestas (no escriben nada) ----------
export async function proposeAction(db: SupabaseClient, clinicId: string, userId: string, name: string, a: any, now: number): Promise<Proposal> {
  const exp = now + TTL, nonce = randomUUID(), t = today(now)
  const build = (action: string, data: Record<string, unknown>, summary: string): Proposal => ({ ok: true, summary, token: makeToken({ a: action, d: data, c: clinicId, u: userId, e: exp, n: nonce }) })
  try {
    if (name === "propose_patient") {
      const firstName = clean(a?.firstName, 60), lastName = clean(a?.lastName, 60), cedula = clean(a?.cedula, 20), phone = clean(a?.phone, 30), email = clean(a?.email, 100)
      const dob = a?.dateOfBirth
      if (!firstName || !lastName) return fail("Faltan el nombre y el apellido.")
      if (digits(cedula).length < 6) return fail("Falta la cédula (al menos 6 dígitos).")
      if (digits(phone).length < 6) return fail("Falta el teléfono (al menos 6 dígitos).")
      if (!validDay(dob) || dob >= t || dob < "1900-01-01") return fail("Falta la fecha de nacimiento válida (YYYY-MM-DD).")
      if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return fail("El email no es válido.")
      const gender = ["masculino", "femenino", "otro"].includes(clean(a?.gender, 12)) ? clean(a.gender, 12) : "otro"
      const { data: same } = await db.from("patients").select("first_name, last_name, cedula").eq("clinic_id", clinicId).limit(5000)
      const dup = (same ?? []).find((p: any) => digits(p.cedula) === digits(cedula))
      if (dup) return fail(`Ya existe un paciente con esa cédula: ${pname(dup)}.`)
      return build("patient", { firstName, lastName, cedula, phone, email, dateOfBirth: dob, gender }, `Crear paciente:\n• ${firstName} ${lastName}\n• Cédula: ${cedula}\n• Teléfono: ${phone}${email ? `\n• Email: ${email}` : ""}\n• Nacimiento: ${dob}`)
    }
    if (name === "propose_appointment") {
      const p = await getPatient(db, clinicId, a?.patientId)
      if (!p) return fail("No encontré a ese paciente. Buscalo primero con find_patient.")
      const date = a?.date, start = clean(a?.startTime, 5)
      if (!validDay(date) || date < t) return fail("La fecha del turno no es válida o ya pasó.")
      if (!TIME.test(start)) return fail("Falta la hora de inicio (HH:MM).")
      const endRaw = clean(a?.endTime, 5), end = TIME.test(endRaw) ? endRaw : hm(Math.min(minutes(start) + 60, 23 * 60 + 59))
      if (minutes(end) <= minutes(start)) return fail("La hora de fin tiene que ser posterior a la de inicio.")
      const branch = await resolveBranch(db, clinicId, a?.branch, true); if ("error" in branch) return fail(branch.error as string)
      const pro = await resolveProfessional(db, clinicId, a?.professional); if ("error" in pro) return fail(pro.error as string)
      const clash = pro.name ? await overlapping(db, clinicId, date, start, end, pro.name) : []
      if (clash.length && a?.allowOverlap !== true) return fail(`${pro.name} ya tiene un turno que se superpone ese día (${String(clash[0].start_time).slice(0, 5)}-${String(clash[0].end_time).slice(0, 5)}). Si igual querés agendarlo, avisame.`)
      const type = clean(a?.type, 60) || "Sesión", notes = clean(a?.notes, 300)
      return build("appointment", { patientId: p.id, date, start, end, type, notes, professional: pro.name, branchId: branch.id }, `Agendar turno:\n• Paciente: ${pname(p)}\n• ${date} de ${start} a ${end}\n• Tipo: ${type}${pro.name ? `\n• Profesional: ${pro.name}` : ""}${branch.name ? `\n• Sucursal: ${branch.name}` : ""}${notes ? `\n• Nota: ${notes}` : ""}${clash.length ? "\n• Aviso: se superpone con otro turno del profesional." : ""}`)
    }
    if (name === "propose_payment") {
      const p = await getPatient(db, clinicId, a?.patientId)
      if (!p) return fail("No encontré a ese paciente. Buscalo primero con find_patient.")
      const amount = Number(a?.amount)
      if (!Number.isFinite(amount) || amount <= 0 || amount > 10_000_000) return fail("Falta el monto del pago.")
      const f = paymentFields(a); if ("error" in f) return fail(f.error as string)
      const status = a?.status === "pendiente" ? "pendiente" : "pagado"
      const kind = a?.kind === "cuponera" ? "cuponera" : "individual"
      let sessions: number | null = null
      if (kind === "cuponera") {
        if (await isDental(db, clinicId)) return fail("En odontología no se usan cuponeras: registralo como pago individual.")
        sessions = Math.trunc(Number(a?.sessions))
        if (!Number.isFinite(sessions) || sessions < 2 || sessions > 100) return fail("La cuponera necesita la cantidad de sesiones (2 o más).")
      }
      const date = validDay(a?.date) ? a.date : t
      const branch = await resolveBranch(db, clinicId, a?.branch, false)
      const description = clean(a?.description, 200)
      const how = f.method === "tarjeta" ? `tarjeta de ${f.cardType}${f.cardBrand ? " " + f.cardBrand : ""}` : f.method
      return build("payment", { patientId: p.id, amount, method: f.method, cardType: f.cardType, cardBrand: f.cardBrand, status, kind, sessions, date, description, branchId: "error" in branch ? null : branch.id }, `Registrar ${status === "pagado" ? "pago" : "deuda (pago pendiente)"}:\n• Paciente: ${pname(p)}\n• ${kind === "cuponera" ? `Cuponera de ${sessions} sesiones` : "Pago individual"}: ${money(amount)}\n• Medio: ${how}\n• Fecha: ${date}${description ? `\n• Detalle: ${description}` : ""}`)
    }
    if (name === "propose_pay_pending") {
      const id = a?.paymentId
      if (typeof id !== "string" || !UUID.test(id)) return fail("Falta indicar cuál es el pago pendiente.")
      const { data: pay } = await db.from("payments").select("id, patient_id, amount, status, description").eq("clinic_id", clinicId).eq("id", id).maybeSingle()
      if (!pay || (pay as any).status !== "pendiente") return fail("Ese pago no existe o ya no está pendiente.")
      const p = await getPatient(db, clinicId, (pay as any).patient_id)
      const f = paymentFields(a); if ("error" in f) return fail(f.error as string)
      const how = f.method === "tarjeta" ? `tarjeta de ${f.cardType}${f.cardBrand ? " " + f.cardBrand : ""}` : f.method
      return build("pay_pending", { paymentId: id, method: f.method, cardType: f.cardType, cardBrand: f.cardBrand, date: t }, `Marcar como pagado:\n• Paciente: ${p ? pname(p) : "paciente"}\n• Monto: ${money(Number((pay as any).amount))}${(pay as any).description ? ` (${(pay as any).description})` : ""}\n• Medio: ${how}\n• Fecha de cobro: ${t}`)
    }
    if (name === "propose_appointment_status") {
      const id = a?.appointmentId, status = clean(a?.status, 20)
      if (typeof id !== "string" || !UUID.test(id)) return fail("Falta indicar cuál es el turno.")
      if (!STATUSES.includes(status)) return fail("El estado tiene que ser: programado, realizado, cancelado o no_asistio.")
      const { data: ap } = await db.from("appointments").select("id, patient_id, date, start_time, status").eq("clinic_id", clinicId).eq("id", id).maybeSingle()
      if (!ap) return fail("No encontré ese turno.")
      const p = (ap as any).patient_id ? await getPatient(db, clinicId, (ap as any).patient_id) : null
      const label: Record<string, string> = { programado: "programado", realizado: "realizado", cancelado: "cancelado", no_asistio: "no asistió" }
      return build("appointment_status", { appointmentId: id, status }, `Cambiar el turno de ${p ? pname(p) : "reserva online"} del ${(ap as any).date} ${String((ap as any).start_time).slice(0, 5)}:\n• De «${(ap as any).status}» a «${label[status]}»`)
    }
    return fail("Acción no disponible.")
  } catch (e: any) {
    if (e?.message === "not_configured") throw e
    return fail("No pude preparar esa acción.")
  }
}

// ---------- Ejecución (solo con un token firmado y vigente, de este usuario y esta clínica) ----------
export type Hooks = { syncGoogle?: (appointmentId: string, action: "upsert" | "delete") => Promise<string> }
const googleNote = (r: string) => (r === "synced" ? " También quedó en Google Calendar." : r.startsWith("failed") ? ` Ojo: no pude sincronizarlo con Google Calendar${r.length > 7 ? " (" + r.slice(7) + ")" : ""}.` : "")
export async function executeAction(db: SupabaseClient, clinicId: string, userId: string, token: unknown, now: number, hooks: Hooks = {}): Promise<{ ok: boolean; message: string; refresh?: boolean }> {
  const t = readToken(token)
  if (!t || t.c !== clinicId || t.u !== userId || typeof t.e !== "number" || typeof t.n !== "string" || !UUID.test(t.n)) return { ok: false, message: "Esa propuesta no es válida. Pedímela de nuevo." }
  if (now > t.e) return { ok: false, message: "La propuesta venció (15 minutos). Pedímela de nuevo." }
  const d = t.d ?? {}
  try {
    if (t.a === "patient") {
      const { data: same } = await db.from("patients").select("cedula").eq("clinic_id", clinicId).limit(5000)
      if ((same ?? []).some((p: any) => digits(p.cedula) === digits(d.cedula))) return { ok: false, message: "Ya existe un paciente con esa cédula. No creé nada." }
      const { error } = await db.from("patients").insert({ id: t.n, clinic_id: clinicId, cedula: d.cedula, first_name: d.firstName, last_name: d.lastName, email: d.email ?? "", phone: d.phone, date_of_birth: d.dateOfBirth, gender: d.gender, address: "", occupation: "", emergency_contact_name: "", emergency_contact_phone: "", emergency_contact_relationship: "", medical_history: "", allergies: "", contraindications: "", current_medications: "", diagnosis: "", referred_by: "", notes: "", status: "activo" })
      if (error) return { ok: false, message: error.code === "23505" ? "Esa propuesta ya se había confirmado." : "No pude crear el paciente." }
      return { ok: true, refresh: true, message: `Listo: creé al paciente ${d.firstName} ${d.lastName}.` }
    }
    if (t.a === "appointment") {
      const p = await getPatient(db, clinicId, d.patientId)
      if (!p) return { ok: false, message: "El paciente ya no existe. No agendé nada." }
      const { error } = await db.from("appointments").insert({ id: t.n, clinic_id: clinicId, branch_id: d.branchId ?? null, patient_id: p.id, professional_name: d.professional ?? null, booking_source: "manual", reservation_accepted_terms: false, date: d.date, start_time: d.start, end_time: d.end, status: "programado", type: d.type, notes: d.notes ?? "" })
      if (error) return { ok: false, message: error.code === "23505" ? "Esa propuesta ya se había confirmado." : "No pude agendar el turno." }
      const g = hooks.syncGoogle ? await hooks.syncGoogle(t.n, "upsert") : ""
      return { ok: true, refresh: true, message: `Listo: agendé a ${pname(p)} el ${d.date} a las ${d.start}.${googleNote(g)}` }
    }
    if (t.a === "payment") {
      const p = await getPatient(db, clinicId, d.patientId)
      if (!p) return { ok: false, message: "El paciente ya no existe. No registré nada." }
      const cup = d.kind === "cuponera"
      const { error } = await db.from("payments").insert({ id: t.n, clinic_id: clinicId, branch_id: d.branchId ?? null, patient_id: p.id, session_id: null, payment_kind: d.kind, account_name: cup ? pname(p) : null, package_sessions_total: cup ? d.sessions : null, linked_session_ids: [], dental_treatment_ids: [], amount: d.amount, method: d.method, card_type: d.method === "tarjeta" ? d.cardType : null, card_brand: d.method === "tarjeta" ? d.cardBrand : null, status: d.status, date: d.date, description: d.description ?? "", attachments: [] })
      if (error) return { ok: false, message: error.code === "23505" ? "Esa propuesta ya se había confirmado." : "No pude registrar el pago." }
      return { ok: true, refresh: true, message: `Listo: registré ${d.status === "pagado" ? "el pago" : "la deuda"} de ${money(d.amount)} de ${pname(p)}.` }
    }
    if (t.a === "pay_pending") {
      const { data, error } = await db.from("payments").update({ status: "pagado", method: d.method, card_type: d.method === "tarjeta" ? d.cardType : null, card_brand: d.method === "tarjeta" ? d.cardBrand : null, date: d.date }).eq("clinic_id", clinicId).eq("id", d.paymentId).eq("status", "pendiente").select("id")
      if (error) return { ok: false, message: "No pude actualizar el pago." }
      if (!data?.length) return { ok: false, message: "Ese pago ya no estaba pendiente. No cambié nada." }
      return { ok: true, refresh: true, message: "Listo: marqué el pago como pagado." }
    }
    if (t.a === "appointment_status") {
      const { data, error } = await db.from("appointments").update({ status: d.status }).eq("clinic_id", clinicId).eq("id", d.appointmentId).select("id")
      if (error) return { ok: false, message: "No pude actualizar el turno." }
      if (!data?.length) return { ok: false, message: "No encontré ese turno." }
      const g = hooks.syncGoogle ? await hooks.syncGoogle(d.appointmentId, d.status === "cancelado" ? "delete" : "upsert") : ""
      return { ok: true, refresh: true, message: `Listo: actualicé el estado del turno.${googleNote(g === "deleted" ? "synced" : g)}` }
    }
    return { ok: false, message: "Acción no disponible." }
  } catch { return { ok: false, message: "No pude completar la acción." } }
}
