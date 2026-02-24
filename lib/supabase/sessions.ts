import type { Attachment, Session } from "@/lib/types"
import { getSupabaseClient } from "./client"

type SessionRow = {
  id: string
  clinic_id: string
  patient_id: string
  date: string
  duration: number
  type: string
  notes: string
  template_used: string | null
  objectives: string
  techniques: string
  evolution: string
  created_at: string
}

type SessionDocumentRow = {
  id: string
  clinic_id: string
  session_id: string
  name: string
  type: Attachment["type"]
  url: string
  uploaded_at: string
}

function mapDocumentRow(row: SessionDocumentRow): Attachment {
  return {
    id: row.id,
    name: row.name,
    type: row.type,
    url: row.url,
    uploadedAt: row.uploaded_at,
  }
}

function mapSessionRow(row: SessionRow, documents: SessionDocumentRow[]): Session {
  return {
    id: row.id,
    patientId: row.patient_id,
    clinicId: row.clinic_id,
    date: row.date,
    duration: row.duration,
    type: row.type,
    notes: row.notes,
    templateUsed: row.template_used ?? undefined,
    objectives: row.objectives,
    techniques: row.techniques,
    evolution: row.evolution,
    attachments: documents.map(mapDocumentRow),
    createdAt: row.created_at.slice(0, 10),
  }
}

function mapSessionToInsert(session: Omit<Session, "id" | "clinicId" | "createdAt">, clinicId: string) {
  return {
    clinic_id: clinicId,
    patient_id: session.patientId,
    date: session.date,
    duration: session.duration,
    type: session.type,
    notes: session.notes,
    template_used: session.templateUsed ?? null,
    objectives: session.objectives,
    techniques: session.techniques,
    evolution: session.evolution,
  }
}

async function replaceSessionDocuments(clinicId: string, sessionId: string, attachments: Attachment[]) {
  const supabase = getSupabaseClient() as any

  const { error: deleteError } = await supabase
    .from("session_documents")
    .delete()
    .eq("clinic_id", clinicId)
    .eq("session_id", sessionId)
  if (deleteError) throw deleteError

  if (attachments.length === 0) return

  const payload = attachments.map((att) => ({
    clinic_id: clinicId,
    session_id: sessionId,
    name: att.name,
    type: att.type,
    url: att.url,
    uploaded_at: att.uploadedAt || new Date().toISOString().slice(0, 10),
  }))

  const { error: insertError } = await supabase.from("session_documents").insert(payload)
  if (insertError) throw insertError
}

export async function fetchSessionsFromSupabase(clinicId: string): Promise<Session[]> {
  const supabase = getSupabaseClient() as any
  const { data, error } = await supabase
    .from("sessions")
    .select("*, session_documents(*)")
    .eq("clinic_id", clinicId)
    .order("date", { ascending: false })

  if (error) throw error

  return (data ?? []).map((row: any) =>
    mapSessionRow(
      row as SessionRow,
      ((row as { session_documents?: SessionDocumentRow[] }).session_documents ?? []),
    ),
  )
}

export async function createSessionInSupabase(
  clinicId: string,
  session: Omit<Session, "id" | "clinicId" | "createdAt">,
): Promise<Session> {
  const supabase = getSupabaseClient() as any
  const { data, error } = await supabase
    .from("sessions")
    .insert(mapSessionToInsert(session, clinicId))
    .select("*")
    .single()

  if (error || !data) throw error ?? new Error("No se pudo crear sesion")

  await replaceSessionDocuments(clinicId, data.id, session.attachments ?? [])

  return {
    ...mapSessionRow(data as SessionRow, []),
    attachments: session.attachments ?? [],
  }
}

export async function updateSessionInSupabase(id: string, data: Partial<Session>): Promise<void> {
  const supabase = getSupabaseClient() as any

  const payload: Record<string, unknown> = {}
  if (data.patientId !== undefined) payload.patient_id = data.patientId
  if (data.date !== undefined) payload.date = data.date
  if (data.duration !== undefined) payload.duration = data.duration
  if (data.type !== undefined) payload.type = data.type
  if (data.notes !== undefined) payload.notes = data.notes
  if (data.templateUsed !== undefined) payload.template_used = data.templateUsed || null
  if (data.objectives !== undefined) payload.objectives = data.objectives
  if (data.techniques !== undefined) payload.techniques = data.techniques
  if (data.evolution !== undefined) payload.evolution = data.evolution

  if (Object.keys(payload).length > 0) {
    const { error } = await supabase.from("sessions").update(payload).eq("id", id)
    if (error) throw error
  }

  if (data.attachments !== undefined) {
    const clinicId = data.clinicId
    if (!clinicId) {
      throw new Error("clinicId es requerido para actualizar documentos de sesion")
    }
    await replaceSessionDocuments(clinicId, id, data.attachments)
  }
}

export async function deleteSessionInSupabase(id: string): Promise<void> {
  const supabase = getSupabaseClient() as any
  const { error } = await supabase.from("sessions").delete().eq("id", id)
  if (error) throw error
}
