import { NextRequest, NextResponse } from "next/server"
import { z } from "zod"
import { getServiceRoleSupabaseClient } from "@/lib/supabase/server"
import { AdminError, adminFailure, boundedBody, qrPayloadSchema, receiptType } from "@/lib/clinic-administration-server"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"
type Context = { params: Promise<{ clinicId: string }> }
export async function GET(request: NextRequest, context: Context) {
  try {
    const { clinicId } = await context.params
    z.string().uuid().parse(clinicId)
    const kind = z.enum(["enrollment", "payment"]).parse(request.nextUrl.searchParams.get("kind"))
    const db = getServiceRoleSupabaseClient()
    const { data: settings, error } = await db.from("clinic_admin_settings").select("enrollment_enabled,payments_enabled,plan_ids,transfer_instructions").eq("clinic_id", clinicId).maybeSingle()
    if (error) throw error
    if (!settings || !(kind === "enrollment" ? settings.enrollment_enabled : settings.payments_enabled)) throw new AdminError("Este formulario no está habilitado", 404)
    const [clinic, plans, branches] = await Promise.all([
      db.from("clinics").select("name").eq("id", clinicId).single(),
      db.from("billing_plans").select("id,name,price,plan_type,session_count").eq("clinic_id", clinicId).eq("is_active", true).in("id", settings.plan_ids),
      db.from("clinic_branches").select("id,name").eq("clinic_id", clinicId).eq("is_active", true),
    ])
    if (clinic.error || plans.error || branches.error) throw new Error("Catalog unavailable")
    return NextResponse.json({ name: clinic.data.name, plans: plans.data, branches: branches.data, transferInstructions: settings.transfer_instructions }, { headers: { "Cache-Control": "no-store" } })
  } catch (error) { return adminFailure(error) }
}
export async function POST(request: NextRequest, context: Context) {
  try {
    const { clinicId } = await context.params
    z.string().uuid().parse(clinicId)
    const body = await boundedBody(request, 4 * 1024 * 1024 + 32768)
    const form = await new Response(body, { headers: { "Content-Type": request.headers.get("content-type") ?? "" } }).formData()
    const raw = String(form.get("payload") ?? "")
    if (raw.length > 10000) throw new AdminError("Datos demasiado extensos")
    const payload = qrPayloadSchema.parse(JSON.parse(raw))
    const db = getServiceRoleSupabaseClient()
    const { data: cfg, error: cfgError } = await db.from("clinic_admin_settings").select("enrollment_enabled,payments_enabled").eq("clinic_id", clinicId).maybeSingle()
    if (cfgError) throw cfgError
    if (!cfg || !(payload.kind === "enrollment" ? cfg.enrollment_enabled : cfg.payments_enabled)) throw new AdminError("Formulario no habilitado", 404)
    const receipt = form.get("receipt")
    let path: string | null = null
    if (receipt instanceof File && receipt.size > 0) {
      if (receipt.size > 4194304) throw new AdminError("El comprobante supera los 4 MB")
      const bytes = new Uint8Array(await receipt.arrayBuffer())
      const type = receiptType(bytes)
      path = `${clinicId}/${payload.id}/${crypto.randomUUID()}.${type.ext}`
      const { error } = await db.storage.from("clinic-qr-receipts").upload(path, bytes, { contentType: type.mime, upsert: false })
      if (error) throw error
    } else if (payload.method === "transferencia") throw new AdminError("Adjuntá el comprobante de transferencia")
    const { error } = await db.rpc("submit_clinic_qr_request", { p_clinic: clinicId, p_payload: payload, p_receipt: path })
    if (error) {
      // A network failure can happen after commit: only remove an object if no saved request references it.
      if (path) {
        const saved = await db.from("clinic_qr_requests").select("receipt_path").eq("id", payload.id).eq("clinic_id", clinicId).maybeSingle()
        if (!saved.error && saved.data?.receipt_path !== path) await db.storage.from("clinic-qr-receipts").remove([path])
      }
      if (error.code === "P0001") throw new AdminError(error.message)
      throw error
    }
    // On an idempotent retry the first receipt remains authoritative.
    if (path) {
      const saved = await db.from("clinic_qr_requests").select("receipt_path").eq("id", payload.id).eq("clinic_id", clinicId).maybeSingle()
      if (!saved.error && saved.data && saved.data.receipt_path !== path) await db.storage.from("clinic-qr-receipts").remove([path])
    }
    return NextResponse.json({ received: true }, { status: 202 })
  } catch (error) { return adminFailure(error) }
}
