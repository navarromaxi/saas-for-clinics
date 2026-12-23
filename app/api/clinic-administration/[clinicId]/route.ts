import { NextRequest, NextResponse } from "next/server"
import { z } from "zod"
import { createHash } from "node:crypto"
import { AdminError, adminFailure, boundedBody, initializeClinicQrSettings, requireClinicAdmin } from "@/lib/clinic-administration-server"
import { buildClinicAlerts, clinicDate } from "@/lib/clinic-administration"
import type { Appointment, Patient, Payment } from "@/lib/types"

export const dynamic = "force-dynamic"
type Context = { params: Promise<{ clinicId: string }> }
const template = z.string().trim().min(1).max(2000)
const actionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("settings"), enrollment_enabled: z.boolean(), payments_enabled: z.boolean(), plan_ids: z.array(z.string().uuid()).max(200), transfer_instructions: z.string().max(4000), templates: z.object({ sessions: template, debt: template, appointment: template }) }).strict(),
  z.object({ action: z.literal("review"), id: z.string().uuid(), approve: z.boolean(), date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), note: z.string().max(1000) }).strict(),
  z.object({ action: z.literal("contact"), key: z.string().regex(/^[a-f0-9]{64}$/), undo: z.boolean(), timestamp: z.string().datetime().optional() }).strict(),
  z.object({ action: z.literal("receipt"), id: z.string().uuid() }).strict(),
])
async function allRows(db: any, table: string, columns: string, clinicId: string) {
  const rows: any[] = []
  for (let start = 0; ; start += 1000) {
    const { data, error } = await db.from(table).select(columns).eq("clinic_id", clinicId).order(table === "clinic_alert_contacts" ? "alert_key" : "id").range(start, start + 999)
    if (error) throw error
    rows.push(...data)
    if (data.length < 1000) return rows
  }
}
export async function GET(request: NextRequest, context: Context) {
  try {
    const { clinicId } = await context.params
    const { db } = await requireClinicAdmin(request, clinicId)
    const mode = request.nextUrl.searchParams.get("mode")
    if (mode === "alerts") {
      const [patients, payments, appointments, contacts, clinic] = await Promise.all([
        allRows(db, "patients", "id,first_name,last_name,phone,status", clinicId),
        allRows(db, "payments", "id,patient_id,status,payment_kind,package_sessions_total,linked_session_ids,amount", clinicId),
        allRows(db, "appointments", "id,patient_id,status,date,start_time", clinicId),
        allRows(db, "clinic_alert_contacts", "alert_key,contacted_at", clinicId),
        db.from("clinics").select("name").eq("id", clinicId).single(),
      ])
      if (clinic.error) throw clinic.error
      const alerts = buildClinicAlerts(
        patients.map(p => ({ id: p.id, firstName: p.first_name, lastName: p.last_name, phone: p.phone ?? "", status: p.status })) as Patient[],
        payments.map(p => ({ id: p.id, patientId: p.patient_id, status: p.status, paymentKind: p.payment_kind, packageSessionsTotal: p.package_sessions_total, linkedSessionIds: p.linked_session_ids, amount: Number(p.amount) })) as Payment[],
        appointments.map(a => ({ id: a.id, patientId: a.patient_id, status: a.status, date: a.date, startTime: a.start_time })) as Appointment[],
        clinic.data.name, clinicDate(),
      )
      return NextResponse.json({ alerts: alerts.map(a => ({ ...a, key: createHash("sha256").update(a.key).digest("hex") })), contacts }, { headers: { "Cache-Control": "no-store" } })
    }
    const status = z.enum(["pending", "approved", "rejected"]).parse(request.nextUrl.searchParams.get("status") ?? "pending")
    const offset = z.coerce.number().int().min(0).max(100000).parse(request.nextUrl.searchParams.get("offset") ?? 0)
    const [settings, requests] = await Promise.all([
      db.from("clinic_admin_settings").select("*").eq("clinic_id", clinicId).maybeSingle(),
      db.from("clinic_qr_requests").select("*", { count: "exact" }).eq("clinic_id", clinicId).eq("status", status).order("created_at", { ascending: false }).order("id").range(offset, offset + 24),
    ])
    if (settings.error || requests.error) throw settings.error ?? requests.error
    const currentSettings = settings.data ?? await initializeClinicQrSettings(db, clinicId)
    return NextResponse.json({ settings: currentSettings, requests: requests.data, total: requests.count }, { headers: { "Cache-Control": "no-store" } })
  } catch (error) { return adminFailure(error) }
}
export async function POST(request: NextRequest, context: Context) {
  try {
    const { clinicId } = await context.params
    const { db, userId } = await requireClinicAdmin(request, clinicId)
    const action = actionSchema.parse(JSON.parse((await boundedBody(request, 65536)).toString("utf8")))
    if (action.action === "settings") {
      const { action: _, ...settings } = action
      const plans = await db.from("billing_plans").select("id,plan_type,session_count").eq("clinic_id", clinicId).eq("is_active", true).in("id", settings.plan_ids)
      if (plans.error) throw plans.error
      if (plans.data.length !== new Set(settings.plan_ids).size || plans.data.some(p => p.plan_type === "cuponera" && (p.session_count ?? 0) < 2)) throw new AdminError("Seleccioná planes activos y cuponeras con al menos dos sesiones")
      if ((settings.enrollment_enabled || settings.payments_enabled) && !settings.plan_ids.length) throw new AdminError("Seleccioná al menos un plan")
      const { error } = await db.from("clinic_admin_settings").upsert({ clinic_id: clinicId, ...settings })
      if (error) throw error
    } else if (action.action === "review") {
      const { error } = await db.rpc("review_clinic_qr_request", { p_clinic: clinicId, p_id: action.id, p_user: userId, p_approve: action.approve, p_date: action.date, p_note: action.note })
      if (error?.code === "P0001") throw new AdminError(error.message)
      if (error) throw error
    } else if (action.action === "receipt") {
      const { data, error } = await db.from("clinic_qr_requests").select("receipt_path").eq("clinic_id", clinicId).eq("id", action.id).single()
      if (error || !data.receipt_path) throw new AdminError("No hay comprobante disponible", 404)
      const signed = await db.storage.from("clinic-qr-receipts").createSignedUrl(data.receipt_path, 300)
      if (signed.error) throw signed.error
      return NextResponse.json({ url: signed.data.signedUrl })
    } else if (action.undo) {
      if (!action.timestamp) throw new AdminError("Falta la referencia del contacto")
      const { error } = await db.from("clinic_alert_contacts").delete().eq("clinic_id", clinicId).eq("alert_key", action.key).eq("contacted_by", userId).eq("contacted_at", action.timestamp)
      if (error) throw error
    } else {
      const timestamp = new Date().toISOString()
      const { error } = await db.from("clinic_alert_contacts").upsert({ clinic_id: clinicId, alert_key: action.key, contacted_at: timestamp, contacted_by: userId })
      if (error) throw error
      return NextResponse.json({ timestamp })
    }
    return NextResponse.json({ ok: true })
  } catch (error) { return adminFailure(error) }
}
