import { NextRequest, NextResponse } from "next/server"
import { AdminError, adminFailure, requireClinicAdmin } from "@/lib/clinic-administration-server"
import { MAX_AUDIO_BYTES, MAX_SECONDS, audioKind, createDraft, createSessionFromNote, listVoiceNotes, purgeVoiceAudio, saveVoiceNote, transcribeAudio } from "@/lib/clinic-voice-notes"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"
export const maxDuration = 60
type Context = { params: Promise<{ clinicId: string }> }
const json = (status: number, body: unknown) => NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } })

// Solo si el asistente está activado Y la clínica tiene el acceso clínico (son datos de salud).
async function requireVoice(request: NextRequest, clinicId: string) {
  const auth = await requireClinicAdmin(request, clinicId)
  const { data, error } = await auth.db.from("clinic_ai_assistant").select("enabled, clinical_access").eq("clinic_id", clinicId).maybeSingle()
  if (error || !data || data.enabled !== true || data.clinical_access !== true) throw new AdminError("Las notas de voz no están activadas en esta clínica.", 403)
  return auth
}

// GET ?patientId=…  → notas de voz guardadas de ese paciente (con enlace temporal al audio mientras no venza).
export async function GET(request: NextRequest, context: Context) {
  try {
    const { clinicId } = await context.params
    const { db } = await requireVoice(request, clinicId)
    const patientId = request.nextUrl.searchParams.get("patientId") ?? ""
    return json(200, { notes: await listVoiceNotes(db, clinicId, patientId) })
  } catch (error) { return adminFailure(error) }
}

// POST multipart (audio + seconds) → transcribe y deja un borrador. POST JSON {save:{id,patientId,transcript}} → lo guarda en la historia.
export async function POST(request: NextRequest, context: Context) {
  try {
    const { clinicId } = await context.params
    const { db, userId } = await requireVoice(request, clinicId)
    const type = request.headers.get("content-type") ?? ""
    if (type.includes("application/json")) {
      const body: any = await request.json().catch(() => null)
      const r = await saveVoiceNote(db, clinicId, userId, { id: body?.save?.id, patientId: body?.save?.patientId, transcript: body?.save?.transcript })
      if (!r.ok) throw new AdminError(r.error)
      void purgeVoiceAudio(db).catch(() => {})
      if (body?.save?.asSession === true) {
        const made = await createSessionFromNote(db, clinicId, body.save.patientId, body.save.transcript)
        return json(200, { ok: true, session: made })
      }
      return json(200, { ok: true })
    }
    const length = Number(request.headers.get("content-length"))
    if (!Number.isFinite(length) || length <= 0 || length > MAX_AUDIO_BYTES + 20000) throw new AdminError("El audio es demasiado largo (máximo 3 minutos).", 413)
    const form = await request.formData().catch(() => null)
    const file = form?.get("audio")
    const seconds = Number(form?.get("seconds"))
    const kind = file instanceof Blob ? audioKind(file.type) : null
    if (!(file instanceof Blob) || !kind) throw new AdminError("No recibí un audio válido.")
    if (file.size < 1000 || file.size > MAX_AUDIO_BYTES) throw new AdminError("El audio es demasiado corto o demasiado largo (máximo 3 minutos).", 413)
    if (!Number.isFinite(seconds) || seconds < 1 || seconds > MAX_SECONDS + 5) throw new AdminError("El audio dura más de 3 minutos.", 413)
    const apiKey = process.env.OPENAI_API_KEY
    if (!apiKey) throw new AdminError("La transcripción todavía no está configurada en el servidor.", 503)
    let transcript: string
    try { transcript = await transcribeAudio(file, `nota.${kind.ext}`, apiKey) }
    catch (e: any) {
      console.error("voice_transcribe_failure", String(e?.message ?? "error").slice(0, 60))
      throw new AdminError(e?.message === "transcribe_empty" ? "No se escuchó nada en el audio. Probá de nuevo más cerca del micrófono." : "No pude transcribir el audio ahora. Probá de nuevo en un momento.", 502)
    }
    const { id } = await createDraft(db, clinicId, userId, { audio: await file.arrayBuffer(), mime: kind.mime, ext: kind.ext, seconds, transcript })
    return json(200, { id, transcript })
  } catch (error) { return adminFailure(error) }
}
