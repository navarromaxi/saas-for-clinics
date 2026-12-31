// Notas de voz de la clínica. Flujo: se graba (máx. 3 min) → se transcribe con OpenAI → queda un BORRADOR → el profesional
// revisa/corrige el texto (puede escuchar el audio) y elige el paciente → recién ahí se guarda en su historia.
// El audio se guarda 30 días desde que se confirma la nota (borradores sin confirmar: 24 h) y luego se borra; el texto queda.
import { randomUUID } from "node:crypto"

export const BUCKET = "clinic-voice-notes"
export const MAX_SECONDS = 180
export const MAX_AUDIO_BYTES = 3 * 1024 * 1024
export const RETENTION_DAYS = 30
const DRAFT_HOURS = 24
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const EXT: Record<string, string> = { "audio/webm": "webm", "audio/ogg": "ogg", "audio/mp4": "m4a", "audio/mpeg": "mp3", "audio/wav": "wav", "audio/x-m4a": "m4a" }

export function audioKind(mime: unknown): { mime: string; ext: string } | null {
  const base = String(mime ?? "").split(";")[0].trim().toLowerCase()
  return EXT[base] ? { mime: base, ext: EXT[base] } : null
}
const inDays = (now: number, d: number) => new Date(now + d * 86400000).toISOString()

export async function transcribeAudio(audio: Blob, filename: string, apiKey: string, fetchFn: typeof fetch = fetch): Promise<string> {
  const form = new FormData()
  form.append("file", audio, filename)
  form.append("model", process.env.OPENAI_TRANSCRIBE_MODEL || "gpt-4o-transcribe")
  form.append("language", "es")
  form.append("response_format", "json")
  form.append("prompt", "Nota clínica dictada por un profesional de la salud en Uruguay sobre un paciente. Terminología médica, kinesiológica y odontológica.")
  const response = await fetchFn("https://api.openai.com/v1/audio/transcriptions", { method: "POST", redirect: "error", signal: AbortSignal.timeout(50000), headers: { authorization: `Bearer ${apiKey}` }, body: form })
  if (!response.ok) throw new Error(`transcribe_http_${response.status}`)
  const data: any = await response.json()
  const text = typeof data?.text === "string" ? data.text.trim() : ""
  if (!text) throw new Error("transcribe_empty")
  return text.slice(0, 20000)
}

type Db = any
export async function createDraft(db: Db, clinicId: string, userId: string, a: { audio: ArrayBuffer; mime: string; ext: string; seconds: number; transcript: string }, now = Date.now()) {
  const id = randomUUID(), path = `${clinicId}/${id}.${a.ext}`
  const up = await db.storage.from(BUCKET).upload(path, a.audio, { contentType: a.mime, upsert: false })
  if (up.error) throw new Error("storage_upload")
  const ins = await db.from("clinic_voice_notes").insert({ id, clinic_id: clinicId, created_by: userId, status: "draft", transcript: a.transcript, audio_path: path, audio_seconds: Math.max(1, Math.min(600, Math.round(a.seconds))), audio_expires_at: new Date(now + DRAFT_HOURS * 3600000).toISOString() })
  if (ins.error) { await db.storage.from(BUCKET).remove([path]); throw new Error("db_insert") }
  return { id }
}

export async function saveVoiceNote(db: Db, clinicId: string, userId: string, a: { id: unknown; patientId: unknown; transcript: unknown }, now = Date.now()) {
  if (typeof a.id !== "string" || !UUID.test(a.id)) return { ok: false as const, error: "Nota inválida." }
  if (typeof a.patientId !== "string" || !UUID.test(a.patientId)) return { ok: false as const, error: "Elegí el paciente." }
  const transcript = typeof a.transcript === "string" ? a.transcript.trim() : ""
  if (!transcript || transcript.length > 20000) return { ok: false as const, error: "El texto no puede estar vacío ni pasar los 20.000 caracteres." }
  const [note, patient] = await Promise.all([
    db.from("clinic_voice_notes").select("id, status, created_by").eq("clinic_id", clinicId).eq("id", a.id).maybeSingle(),
    db.from("patients").select("id").eq("clinic_id", clinicId).eq("id", a.patientId).maybeSingle(),
  ])
  if (!note.data || note.data.created_by !== userId) return { ok: false as const, error: "No encontré esa nota (puede haber vencido: grabala de nuevo)." }
  if (note.data.status !== "draft") return { ok: false as const, error: "Esa nota ya estaba guardada." }
  if (!patient.data) return { ok: false as const, error: "No encontré a ese paciente en esta clínica." }
  const upd = await db.from("clinic_voice_notes").update({ status: "saved", patient_id: a.patientId, transcript, saved_at: new Date(now).toISOString(), audio_expires_at: inDays(now, RETENTION_DAYS) }).eq("clinic_id", clinicId).eq("id", a.id).eq("status", "draft")
  if (upd.error) return { ok: false as const, error: "No se pudo guardar la nota." }
  return { ok: true as const }
}

export async function listVoiceNotes(db: Db, clinicId: string, patientId: string, now = Date.now()) {
  if (!UUID.test(patientId)) return []
  const { data } = await db.from("clinic_voice_notes").select("id, transcript, audio_path, audio_seconds, audio_deleted_at, audio_expires_at, saved_at").eq("clinic_id", clinicId).eq("patient_id", patientId).eq("status", "saved").order("saved_at", { ascending: false }).limit(50)
  return Promise.all((data ?? []).map(async (n: any) => {
    const live = n.audio_path && !n.audio_deleted_at && Date.parse(n.audio_expires_at) > now
    const signed = live ? await db.storage.from(BUCKET).createSignedUrl(n.audio_path, 3600) : null
    return { id: n.id, text: n.transcript, savedAt: n.saved_at, seconds: n.audio_seconds, audioUrl: signed?.data?.signedUrl ?? null, audioExpiresAt: live ? n.audio_expires_at : null }
  }))
}

// Cada nota de voz confirmada también queda como SESIÓN del paciente (fecha de hoy, 60 min): el texto va en "notas".
// Si la clínica tiene una sola sucursal se usa esa; si tiene varias queda sin sucursal para completarla desde la ficha.
export async function createSessionFromNote(db: Db, clinicId: string, patientId: string, transcript: string, now = Date.now()) {
  const today = new Date(now).toLocaleDateString("en-CA", { timeZone: "America/Montevideo" })
  const { data: branches } = await db.from("branches").select("id").eq("clinic_id", clinicId).limit(2)
  const branchId = (branches ?? []).length === 1 ? branches[0].id : null
  const { error } = await db.from("sessions").insert({ id: randomUUID(), clinic_id: clinicId, branch_id: branchId, patient_id: patientId, professional_name: null, date: today, duration: 60, type: "Sesión (nota de voz)", notes: transcript.trim().slice(0, 20000), template_used: null, objectives: "", techniques: "", evolution: "", measurements: [] })
  return !error
}

// Borra los audios vencidos (los textos guardados se conservan) y los borradores sin confirmar.
export async function purgeVoiceAudio(db: Db, now = Date.now()) {
  const { data } = await db.from("clinic_voice_notes").select("id, status, audio_path").lt("audio_expires_at", new Date(now).toISOString()).is("audio_deleted_at", null).limit(200)
  let purged = 0
  for (const n of data ?? []) {
    if (n.audio_path) { const r = await db.storage.from(BUCKET).remove([n.audio_path]); if (r.error) continue }
    const r = n.status === "draft"
      ? await db.from("clinic_voice_notes").delete().eq("id", n.id)
      : await db.from("clinic_voice_notes").update({ audio_deleted_at: new Date(now).toISOString(), audio_path: null }).eq("id", n.id)
    if (!r.error) purged++
  }
  return purged
}
