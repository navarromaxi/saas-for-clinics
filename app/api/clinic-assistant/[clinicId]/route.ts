import { NextRequest, NextResponse } from "next/server"
import { AdminError, adminFailure, requireClinicAdmin } from "@/lib/clinic-administration-server"
import { chat, validInput } from "@/lib/clinic-assistant"
import { executeAction, proposeAction } from "@/lib/clinic-assistant-actions"
import { syncAppointmentToGoogle } from "@/lib/clinic-assistant-google"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"
type Context = { params: Promise<{ clinicId: string }> }
const json = (status: number, body: unknown) => NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } })

// Apagado por defecto: solo funciona si hay una fila enabled=true en clinic_ai_assistant (la activa el equipo, no la clínica).
async function settings(db: any, clinicId: string) {
  let { data, error } = await db.from("clinic_ai_assistant").select("enabled, instructions, clinical_access").eq("clinic_id", clinicId).maybeSingle()
  if (error) ({ data, error } = await db.from("clinic_ai_assistant").select("enabled, instructions").eq("clinic_id", clinicId).maybeSingle()) // columna clinical_access todavía no creada
  if (error || !data) return { enabled: false, instructions: "", clinical: false }
  return { enabled: data.enabled === true, instructions: String(data.instructions ?? ""), clinical: (data as any).clinical_access === true }
}

export async function GET(request: NextRequest, context: Context) {
  try {
    const { clinicId } = await context.params
    const { db } = await requireClinicAdmin(request, clinicId)
    const s = await settings(db, clinicId)
    return json(200, { enabled: s.enabled, voice: s.enabled && s.clinical })
  } catch (error) { return adminFailure(error) }
}

export async function POST(request: NextRequest, context: Context) {
  try {
    const { clinicId } = await context.params
    const { db, userId } = await requireClinicAdmin(request, clinicId)
    const s = await settings(db, clinicId)
    if (!s.enabled) throw new AdminError("El asistente virtual no está activado en esta clínica.", 403)
    const raw = await request.text()
    if (raw.length > 60000) throw new AdminError("El mensaje es demasiado largo.", 413)
    let body: any; try { body = JSON.parse(raw) } catch { throw new AdminError("Solicitud inválida.") }
    if (typeof body?.confirm === "string") return json(200, await executeAction(db, clinicId, userId, body.confirm, Date.now(), { syncGoogle: (id, action) => syncAppointmentToGoogle(db, id, action) }))
    if (!validInput(body?.messages)) throw new AdminError("Solicitud inválida.")
    const clinic = await db.from("clinics").select("name").eq("id", clinicId).maybeSingle()
    try { return json(200, await chat(clinicId, clinic.data?.name ?? "la clínica", s.instructions, body.messages, db, Date.now(), (name, args) => proposeAction(db, clinicId, userId, name, args, Date.now()), s.clinical)) }
    catch (e: any) {
      console.error("clinic_assistant_failure", String(e?.message ?? "error").slice(0, 60))
      if (e?.message === "ai_not_configured" || e?.message === "not_configured") return json(503, { error: "El asistente todavía no está configurado en el servidor." })
      return json(502, { error: "No pude responder ahora. Probá de nuevo en un momento." })
    }
  } catch (error) { return adminFailure(error) }
}
