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
  const { data } = await db.from("appointments").select("id, start_time, end_time, status, professional_name").eq("clinic_id", clinicId).eq("date", date)
  return (data ?? []).filter((r: any) => !["cancelado", "no_asistio"].includes(r.status) && r.professional_name && r.professional_name === professional && minutes(String(r.start_time)) < minutes(end) && minutes(String(r.end_time)) > minutes(start))
}

// Las acciones sobre datos clínicos exigen además el permiso clinical_access de la clínica (se vuelve a chequear al proponer y al ejecutar).
async function clinicalAllowed(db: SupabaseClient, clinicId: string) {
  const { data, error } = await db.from("clinic_ai_assistant").select("clinical_access").eq("clinic_id", clinicId).maybeSingle()
  return !error && (data as any)?.clinical_access === true
}
const CLINICAL_FIELDS: Record<string, [string, string]> = { medicalHistory: ["medical_history", "Antecedentes"], allergies: ["allergies", "Alergias"], contraindications: ["contraindications", "Contraindicaciones"], currentMedications: ["current_medications", "Medicación actual"], diagnosis: ["diagnosis", "Diagnóstico"], notes: ["notes", "Notas"] }
const short = (v: unknown, n = 80) => { const t = String(v ?? "").replace(/\s+/g, " ").trim(); return t ? (t.length > n ? t.slice(0, n) + "…" : t) : "(vacío)" }
const stamp = (now: number) => { const [y, m, d] = today(now).split("-"); return `${d}/${m}/${y}` }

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
    if (name === "propose_patient_update") {
      const { data: p } = await db.from("patients").select("id, first_name, last_name, phone, email, address, status").eq("clinic_id", clinicId).eq("id", typeof a?.patientId === "string" && UUID.test(a.patientId) ? a.patientId : "00000000-0000-4000-8000-000000000000").maybeSingle()
      if (!p) return fail("No encontré a ese paciente. Buscalo primero con find_patient.")
      const ch: Record<string, string> = {}, lines: string[] = []
      if (clean(a?.phone, 30)) { if (digits(a.phone).length < 6) return fail("El teléfono no es válido."); ch.phone = clean(a.phone, 30); lines.push(`• Teléfono: ${short((p as any).phone)} → ${ch.phone}`) }
      if (clean(a?.email, 100)) { if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean(a.email, 100))) return fail("El email no es válido."); ch.email = clean(a.email, 100); lines.push(`• Email: ${short((p as any).email)} → ${ch.email}`) }
      if (clean(a?.address, 150)) { ch.address = clean(a.address, 150); lines.push(`• Dirección: ${short((p as any).address)} → ${ch.address}`) }
      if (clean(a?.status, 10)) { if (!["activo", "inactivo", "alta"].includes(clean(a.status, 10))) return fail("El estado tiene que ser activo, inactivo o alta."); ch.status = clean(a.status, 10); lines.push(`• Estado: ${(p as any).status} → ${ch.status}`) }
      if (!lines.length) return fail("Falta qué dato cambiar (teléfono, email, dirección o estado).")
      return build("patient_update", { patientId: (p as any).id, changes: ch }, `Actualizar datos de ${pname(p)}:\n${lines.join("\n")}`)
    }
    if (name === "propose_patient_clinical_update") {
      if (!(await clinicalAllowed(db, clinicId))) return fail("Esta clínica no tiene activados los datos clínicos en el asistente.")
      const { data: p } = await db.from("patients").select("*").eq("clinic_id", clinicId).eq("id", typeof a?.patientId === "string" && UUID.test(a.patientId) ? a.patientId : "00000000-0000-4000-8000-000000000000").maybeSingle()
      if (!p) return fail("No encontré a ese paciente. Buscalo primero con find_patient.")
      const replace = a?.mode === "replace"
      const changes: Record<string, string> = {}, lines: string[] = []
      for (const [k, [col, label]] of Object.entries(CLINICAL_FIELDS)) {
        const text = clean(a?.[k], 1500)
        if (!text) continue
        const old = String((p as any)[col] ?? "").trim()
        changes[col] = replace || !old ? text : `${old}\n${stamp(now)}: ${text}`
        lines.push(`• ${label}: ${replace || !old ? short(old, 50) + " → " : "se agrega: "}${short(text, 120)}`)
      }
      if (!lines.length) return fail("Falta qué dato clínico cargar (antecedentes, alergias, contraindicaciones, medicación, diagnóstico o notas).")
      return build("patient_clinical", { patientId: (p as any).id, changes }, `Actualizar datos clínicos de ${pname(p)} (${replace ? "reemplaza lo anterior" : "se suma a lo que ya tiene"}):\n${lines.join("\n")}`)
    }
    if (name === "propose_session") {
      if (!(await clinicalAllowed(db, clinicId))) return fail("Esta clínica no tiene activados los datos clínicos en el asistente.")
      const p = await getPatient(db, clinicId, a?.patientId)
      if (!p) return fail("No encontré a ese paciente. Buscalo primero con find_patient.")
      const date = validDay(a?.date) ? a.date : t
      // Si la persona dice que es una sesión, se anota como sesión aunque el turno estuviera para otro día: solo se frena un error evidente de fecha.
      if (date > new Date(Date.parse(t + "T00:00:00Z") + 60 * 86400000).toISOString().slice(0, 10)) return fail("Esa fecha está a más de 60 días: revisá si es correcta.")
      const duration = Math.trunc(Number(a?.duration)) || 60
      if (duration < 5 || duration > 480) return fail("La duración tiene que ser entre 5 y 480 minutos.")
      const pro = await resolveProfessional(db, clinicId, a?.professional); if ("error" in pro) return fail(pro.error as string)
      const branch = await resolveBranch(db, clinicId, a?.branch, true); if ("error" in branch) return fail(branch.error as string)
      const type = clean(a?.type, 60) || "Sesión", objectives = clean(a?.objectives, 1500), techniques = clean(a?.techniques, 1500), evolution = clean(a?.evolution, 1500), notes = clean(a?.notes, 1500)
      if (!objectives && !techniques && !evolution && !notes) return fail("Falta contar qué se hizo en la sesión (objetivos, técnicas, evolución o notas).")
      return build("session", { patientId: p.id, date, duration, type, professional: pro.name, branchId: branch.id, objectives, techniques, evolution, notes }, `Registrar sesión realizada:\n• Paciente: ${pname(p)}\n• ${date}, ${duration} min, ${type}${pro.name ? `\n• Profesional: ${pro.name}` : ""}${objectives ? `\n• Objetivos: ${short(objectives, 120)}` : ""}${techniques ? `\n• Técnicas: ${short(techniques, 120)}` : ""}${evolution ? `\n• Evolución: ${short(evolution, 160)}` : ""}${notes ? `\n• Notas: ${short(notes, 120)}` : ""}`)
    }
    if (name === "propose_reservation") {
      const id = a?.appointmentId, approve = a?.decision === "approve"
      if (typeof id !== "string" || !UUID.test(id)) return fail("Falta indicar cuál es la reserva.")
      const { data: ap } = await db.from("appointments").select("id, date, start_time, end_time, status, requester_first_name, requester_last_name, requester_phone").eq("clinic_id", clinicId).eq("id", id).maybeSingle()
      const r: any = ap
      if (!r || r.status !== "pendiente_confirmacion") return fail("Esa reserva no existe o ya no está pendiente.")
      const who = `${r.requester_first_name ?? ""} ${r.requester_last_name ?? ""}`.trim() || "reserva online"
      return build("reservation", { appointmentId: id, approve }, `${approve ? "Aprobar" : "Rechazar"} la reserva online de ${who}:\n• ${r.date} de ${String(r.start_time).slice(0, 5)} a ${String(r.end_time).slice(0, 5)}${r.requester_phone ? `\n• Teléfono: ${r.requester_phone}` : ""}\n• ${approve ? "Queda como turno programado." : "Se cancela y se libera el horario."}`)
    }
    if (name === "propose_use_cuponera") {
      const pid = a?.paymentId, sid = a?.sessionId
      if (typeof pid !== "string" || !UUID.test(pid) || typeof sid !== "string" || !UUID.test(sid)) return fail("Faltan indicar la cuponera y la sesión (ids de find_patient).")
      const { data: pay } = await db.from("payments").select("id, patient_id, status, payment_kind, package_sessions_total, linked_session_ids").eq("clinic_id", clinicId).eq("id", pid).maybeSingle()
      const c: any = pay
      if (!c || c.payment_kind !== "cuponera" || c.status !== "pagado") return fail("Esa no es una cuponera pagada.")
      const linked: string[] = Array.isArray(c.linked_session_ids) ? c.linked_session_ids : []
      if (linked.length >= Number(c.package_sessions_total ?? 0)) return fail("A esa cuponera ya no le quedan sesiones.")
      const { data: ses } = await db.from("sessions").select("id, patient_id, date").eq("clinic_id", clinicId).eq("id", sid).maybeSingle()
      const x: any = ses
      if (!x || x.patient_id !== c.patient_id) return fail("Esa sesión no es de ese paciente.")
      if (linked.includes(sid)) return fail("Esa sesión ya está descontada de esta cuponera.")
      const { data: all } = await db.from("payments").select("linked_session_ids").eq("clinic_id", clinicId).eq("patient_id", c.patient_id).eq("payment_kind", "cuponera")
      if ((all ?? []).some((r: any) => Array.isArray(r.linked_session_ids) && r.linked_session_ids.includes(sid))) return fail("Esa sesión ya está descontada de otra cuponera.")
      const p = await getPatient(db, clinicId, c.patient_id)
      return build("use_cuponera", { paymentId: pid, sessionId: sid }, `Descontar una sesión de la cuponera:\n• Paciente: ${p ? pname(p) : "paciente"}\n• Sesión del ${x.date}\n• Le quedarían ${Number(c.package_sessions_total) - linked.length - 1} de ${c.package_sessions_total}`)
    }
    if (name === "propose_waiting_add") {
      const reason = clean(a?.reason, 200)
      if (!reason) return fail("Falta el motivo de la consulta.")
      const priority = ["alta", "media", "baja"].includes(clean(a?.priority, 6)) ? clean(a.priority, 6) : "media"
      const DAYS = ["lunes", "martes", "miércoles", "jueves", "viernes", "sábado", "domingo"]
      const days = (Array.isArray(a?.preferredDays) ? a.preferredDays : []).map((d: unknown) => DAYS.find((x) => norm(x) === norm(d))).filter(Boolean) as string[]
      if (!days.length) return fail("Falta indicar qué días prefiere (lunes a domingo).")
      let patientId: string | null = null, contactName = "", contactPhone = "", label = ""
      if (a?.patientId) { const p = await getPatient(db, clinicId, a.patientId); if (!p) return fail("No encontré a ese paciente."); patientId = p.id; label = pname(p) }
      else { contactName = clean(a?.contactName, 80); contactPhone = clean(a?.contactPhone, 30); if (!contactName || digits(contactPhone).length < 6) return fail("Si no es un paciente registrado, hacen falta el nombre y el teléfono de contacto."); label = `${contactName} (${contactPhone})` }
      const time = clean(a?.preferredTime, 40) || "cualquier horario", notes = clean(a?.notes, 300)
      return build("waiting_add", { patientId, contactName, contactPhone, reason, priority, days, time, notes }, `Anotar en la lista de espera:\n• ${label}\n• Motivo: ${reason}\n• Prioridad: ${priority}\n• Días: ${days.join(", ")} · ${time}${notes ? `\n• Nota: ${notes}` : ""}`)
    }
    if (name === "propose_waiting_update") {
      const id = a?.entryId, st = clean(a?.status, 12)
      if (typeof id !== "string" || !UUID.test(id)) return fail("Falta indicar cuál es la entrada de la lista de espera.")
      if (!["esperando", "contactado", "agendado"].includes(st)) return fail("El estado tiene que ser esperando, contactado o agendado (agendado la saca de la lista).")
      const { data: e } = await db.from("waiting_list_entries").select("id, contact_name, patient_id, status").eq("clinic_id", clinicId).eq("id", id).maybeSingle()
      if (!e) return fail("No encontré esa entrada de la lista de espera.")
      const p = (e as any).patient_id ? await getPatient(db, clinicId, (e as any).patient_id) : null
      return build("waiting_update", { entryId: id, status: st }, `Lista de espera: ${p ? pname(p) : (e as any).contact_name}\n• Estado: ${(e as any).status} → ${st}${st === "agendado" ? " (sale de la lista)" : ""}`)
    }
    if (name === "propose_expense") {
      const amount = Number(a?.amount)
      if (!Number.isFinite(amount) || amount <= 0 || amount > 100_000_000) return fail("Falta el monto del gasto.")
      const category = clean(a?.category, 20)
      if (!["alquiler", "sueldos", "insumos", "servicios", "equipamiento", "marketing", "otros"].includes(category)) return fail("La categoría tiene que ser: alquiler, sueldos, insumos, servicios, equipamiento, marketing u otros.")
      const description = clean(a?.description, 200)
      if (!description) return fail("Falta la descripción del gasto.")
      const date = validDay(a?.date) ? a.date : t, notes = clean(a?.notes, 300)
      const branch = await resolveBranch(db, clinicId, a?.branch, false)
      return build("expense", { amount, category, description, date, notes, branchId: "error" in branch ? null : branch.id }, `Registrar gasto:\n• ${description}\n• Categoría: ${category}\n• Monto: ${money(amount)}\n• Fecha: ${date}${notes ? `\n• Nota: ${notes}` : ""}`)
    }
    if (name === "propose_void_payment") {
      const id = a?.paymentId
      if (typeof id !== "string" || !UUID.test(id)) return fail("Falta indicar cuál es el pago.")
      const { data: pay } = await db.from("payments").select("id, patient_id, amount, status, date, description, payment_kind, linked_session_ids").eq("clinic_id", clinicId).eq("id", id).maybeSingle()
      const c: any = pay
      if (!c || c.status === "anulado") return fail("Ese pago no existe o ya está anulado.")
      const p = await getPatient(db, clinicId, c.patient_id)
      const used = c.payment_kind === "cuponera" && Array.isArray(c.linked_session_ids) && c.linked_session_ids.length
      return build("void_payment", { paymentId: id }, `Anular el pago (no se borra, queda como «anulado»):\n• Paciente: ${p ? pname(p) : "paciente"}\n• ${money(Number(c.amount))} del ${c.date}${c.description ? ` (${c.description})` : ""}${used ? `\n• Ojo: es una cuponera con ${c.linked_session_ids.length} sesión(es) ya descontadas.` : ""}`)
    }
    if (name === "propose_move_appointment") {
      const id = a?.appointmentId
      if (typeof id !== "string" || !UUID.test(id)) return fail("Falta indicar cuál es el turno.")
      const { data: ap } = await db.from("appointments").select("id, patient_id, date, start_time, end_time, status, professional_name").eq("clinic_id", clinicId).eq("id", id).maybeSingle()
      if (!ap) return fail("No encontré ese turno.")
      const cur: any = ap
      if (["cancelado", "no_asistio", "realizado"].includes(cur.status)) return fail(`Ese turno está ${cur.status}: no se puede mover.`)
      const date = validDay(a?.date) ? a.date : cur.date, start = TIME.test(clean(a?.startTime, 5)) ? clean(a.startTime, 5) : String(cur.start_time).slice(0, 5)
      if (date < t) return fail("La nueva fecha ya pasó.")
      const span = minutes(String(cur.end_time)) - minutes(String(cur.start_time))
      const endRaw = clean(a?.endTime, 5), end = TIME.test(endRaw) ? endRaw : hm(Math.min(minutes(start) + Math.max(span, 5), 23 * 60 + 59))
      if (minutes(end) <= minutes(start)) return fail("La hora de fin tiene que ser posterior a la de inicio.")
      const clash = cur.professional_name ? (await overlapping(db, clinicId, date, start, end, cur.professional_name)).filter((r: any) => r.id !== id) : []
      if (clash.length && a?.allowOverlap !== true) return fail(`${cur.professional_name} ya tiene un turno que se superpone en ese horario. Si igual querés moverlo, avisame.`)
      const p = cur.patient_id ? await getPatient(db, clinicId, cur.patient_id) : null
      return build("move_appointment", { appointmentId: id, date, start, end }, `Mover turno de ${p ? pname(p) : "reserva online"}:\n• Antes: ${cur.date} ${String(cur.start_time).slice(0, 5)}\n• Ahora: ${date} de ${start} a ${end}${clash.length ? "\n• Aviso: se superpone con otro turno del profesional." : ""}`)
    }
    return fail("Acción no disponible.")
  } catch (e: any) {
    if (e?.message === "not_configured") throw e
    return fail("No pude preparar esa acción.")
  }
}

// ---------- Ejecución (solo con un token firmado y vigente, de este usuario y esta clínica) ----------
export type Hooks = { syncGoogle?: (appointmentId: string, action: "upsert" | "delete") => Promise<string> }
const googleNote = (r: string) => (r === "synced" ? " También quedó en Google Calendar." : r === "branch_not_connected" ? " Ojo: esa sucursal no tiene Google Calendar conectado, así que no se sincronizó." : r === "calendar_not_selected" ? " Ojo: la sucursal no tiene elegido un calendario de Google, así que no se sincronizó." : r.startsWith("failed") ? ` Ojo: no pude sincronizarlo con Google Calendar${r.length > 7 ? " (" + r.slice(7) + ")" : ""}.` : "")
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
    if (t.a === "patient_update") {
      const { data, error } = await db.from("patients").update(d.changes).eq("clinic_id", clinicId).eq("id", d.patientId).select("id")
      if (error) return { ok: false, message: "No pude actualizar al paciente." }
      if (!data?.length) return { ok: false, message: "No encontré al paciente." }
      return { ok: true, refresh: true, message: "Listo: actualicé los datos del paciente." }
    }
    if (t.a === "patient_clinical") {
      if (!(await clinicalAllowed(db, clinicId))) return { ok: false, message: "Los datos clínicos no están activados en esta clínica." }
      const { data, error } = await db.from("patients").update(d.changes).eq("clinic_id", clinicId).eq("id", d.patientId).select("id")
      if (error) return { ok: false, message: "No pude actualizar los datos clínicos." }
      if (!data?.length) return { ok: false, message: "No encontré al paciente." }
      return { ok: true, refresh: true, message: "Listo: actualicé los datos clínicos del paciente." }
    }
    if (t.a === "session") {
      if (!(await clinicalAllowed(db, clinicId))) return { ok: false, message: "Los datos clínicos no están activados en esta clínica." }
      const p = await getPatient(db, clinicId, d.patientId)
      if (!p) return { ok: false, message: "El paciente ya no existe. No registré nada." }
      const { error } = await db.from("sessions").insert({ id: t.n, clinic_id: clinicId, branch_id: d.branchId ?? null, patient_id: p.id, professional_name: d.professional ?? null, date: d.date, duration: d.duration, type: d.type, notes: d.notes ?? "", template_used: null, objectives: d.objectives ?? "", techniques: d.techniques ?? "", evolution: d.evolution ?? "", measurements: [] })
      if (error) return { ok: false, message: error.code === "23505" ? "Esa propuesta ya se había confirmado." : "No pude registrar la sesión." }
      return { ok: true, refresh: true, message: `Listo: registré la sesión de ${pname(p)} del ${d.date}.` }
    }
    if (t.a === "move_appointment") {
      const { data, error } = await db.from("appointments").update({ date: d.date, start_time: d.start, end_time: d.end }).eq("clinic_id", clinicId).eq("id", d.appointmentId).select("id")
      if (error) return { ok: false, message: "No pude mover el turno." }
      if (!data?.length) return { ok: false, message: "No encontré ese turno." }
      const g = hooks.syncGoogle ? await hooks.syncGoogle(d.appointmentId, "upsert") : ""
      return { ok: true, refresh: true, message: `Listo: moví el turno al ${d.date} a las ${d.start}.${googleNote(g)}` }
    }
    if (t.a === "reservation") {
      const patch = d.approve ? { status: "programado", approved_at: new Date(now).toISOString() } : { status: "cancelado" }
      const { data, error } = await db.from("appointments").update(patch).eq("clinic_id", clinicId).eq("id", d.appointmentId).eq("status", "pendiente_confirmacion").select("id")
      if (error) return { ok: false, message: "No pude actualizar la reserva." }
      if (!data?.length) return { ok: false, message: "Esa reserva ya no estaba pendiente. No cambié nada." }
      const g = d.approve && hooks.syncGoogle ? await hooks.syncGoogle(d.appointmentId, "upsert") : ""
      return { ok: true, refresh: true, message: `Listo: ${d.approve ? "aprobé" : "rechacé"} la reserva.${googleNote(g)}` }
    }
    if (t.a === "use_cuponera") {
      const { data: c } = await db.from("payments").select("patient_id, status, payment_kind, package_sessions_total, linked_session_ids").eq("clinic_id", clinicId).eq("id", d.paymentId).maybeSingle()
      const cc: any = c
      const linked: string[] = Array.isArray(cc?.linked_session_ids) ? cc.linked_session_ids : []
      if (!cc || cc.payment_kind !== "cuponera" || cc.status !== "pagado" || linked.length >= Number(cc.package_sessions_total ?? 0) || linked.includes(d.sessionId)) return { ok: false, message: "La cuponera cambió y ya no se puede descontar. No hice nada." }
      const { error } = await db.from("payments").update({ linked_session_ids: [...linked, d.sessionId] }).eq("clinic_id", clinicId).eq("id", d.paymentId)
      if (error) return { ok: false, message: "No pude descontar la sesión." }
      return { ok: true, refresh: true, message: `Listo: descontué la sesión. Le quedan ${Number(cc.package_sessions_total) - linked.length - 1} a la cuponera.` }
    }
    if (t.a === "waiting_add") {
      const { error } = await db.from("waiting_list_entries").insert({ id: t.n, clinic_id: clinicId, patient_id: d.patientId ?? null, contact_name: d.contactName || null, contact_phone: d.contactPhone || null, reason: d.reason, priority: d.priority, preferred_days: d.days, preferred_time: d.time, status: "esperando", notes: d.notes ?? "" })
      if (error) return { ok: false, message: error.code === "23505" ? "Esa propuesta ya se había confirmado." : "No pude anotarlo en la lista de espera." }
      return { ok: true, refresh: true, message: "Listo: lo anoté en la lista de espera." }
    }
    if (t.a === "waiting_update") {
      const { data, error } = await db.from("waiting_list_entries").update({ status: d.status }).eq("clinic_id", clinicId).eq("id", d.entryId).select("id")
      if (error) return { ok: false, message: "No pude actualizar la lista de espera." }
      if (!data?.length) return { ok: false, message: "No encontré esa entrada." }
      return { ok: true, refresh: true, message: "Listo: actualicé la lista de espera." }
    }
    if (t.a === "expense") {
      const { error } = await db.from("expenses").insert({ id: t.n, clinic_id: clinicId, branch_id: d.branchId ?? null, date: d.date, category: d.category, amount: d.amount, description: d.description, notes: d.notes || null })
      if (error) return { ok: false, message: error.code === "23505" ? "Esa propuesta ya se había confirmado." : "No pude registrar el gasto." }
      return { ok: true, refresh: true, message: `Listo: registré el gasto de ${money(d.amount)}.` }
    }
    if (t.a === "void_payment") {
      const { data, error } = await db.from("payments").update({ status: "anulado" }).eq("clinic_id", clinicId).eq("id", d.paymentId).neq("status", "anulado").select("id")
      if (error) return { ok: false, message: "No pude anular el pago." }
      if (!data?.length) return { ok: false, message: "Ese pago ya estaba anulado o no existe." }
      return { ok: true, refresh: true, message: "Listo: anulé el pago (queda registrado como anulado)." }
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
