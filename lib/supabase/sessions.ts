import { replaceDocuments } from "./replace-documents"
import type { Attachment, Session, SessionMeasurement } from "@/lib/types"
import { getSupabaseClient } from "./client"
import { deleteDocumentFromStorage, getSignedDocumentUrl, isStoragePath } from "./storage"

type SessionRow = {
  id: string
  clinic_id: string
  branch_id: string | null
  patient_id: string
  professional_name: string | null
  exercise_category_id?: string | null
  exercise_subcategory_id?: string | null
  date: string
  duration: number
  type: string
  notes: string
  template_used: string | null
  objectives: string
  techniques: string
  evolution: string
  measurements?: SessionMeasurement[] | null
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

function normalizeMeasurements(value: unknown): SessionMeasurement[] {
  if (Array.isArray(value)) return value as SessionMeasurement[]

  if (typeof value === "string") {
    try {
      const parsed = JSON.parse(value)
      return Array.isArray(parsed) ? (parsed as SessionMeasurement[]) : []
    } catch {
      return []
    }
  }

  return []
}

async function mapDocumentRow(row: SessionDocumentRow): Promise<Attachment> {
  const storagePath = isStoragePath(row.url) ? row.url : undefined
  const resolvedUrl = storagePath ? await getSignedDocumentUrl(storagePath) : row.url

  return {
    id: row.id,
    name: row.name,
    type: row.type,
    url: resolvedUrl,
    storagePath,
    uploadedAt: row.uploaded_at,
  }
}

function mapSessionRow(row: SessionRow, documents: Attachment[]): Session {
  return {
    id: row.id,
    patientId: row.patient_id,
    clinicId: row.clinic_id,
    branchId: row.branch_id ?? undefined,
    professionalName: row.professional_name ?? undefined,
    exerciseCategoryId: row.exercise_category_id ?? undefined,
    exerciseSubcategoryId: row.exercise_subcategory_id ?? undefined,
    date: row.date,
    duration: row.duration,
    type: row.type,
    notes: row.notes,
    templateUsed: row.template_used ?? undefined,
    objectives: row.objectives,
    techniques: row.techniques,
    evolution: row.evolution,
    measurements: normalizeMeasurements(row.measurements),
    attachments: documents,
    createdAt: row.created_at.slice(0, 10),
  }
}

function mapSessionToInsert(session: Omit<Session, "id" | "clinicId" | "createdAt">, clinicId: string) {
  return {
    clinic_id: clinicId,
    branch_id: session.branchId ?? null,
    patient_id: session.patientId,
    professional_name: session.professionalName ?? null,
    exercise_category_id: session.exerciseCategoryId ?? null,
    exercise_subcategory_id: session.exerciseSubcategoryId ?? null,
    date: session.date,
    duration: session.duration,
    type: session.type,
    notes: session.notes,
    template_used: session.templateUsed ?? null,
    objectives: session.objectives,
    techniques: session.techniques,
    evolution: session.evolution,
    measurements: session.measurements ?? [],
  }
}





async function replaceSessionDocuments(clinicId: string, ownerId: string, attachments: Attachment[] = []) {
  await replaceDocuments("session_documents", "session_id", clinicId, ownerId, attachments)
}

export async function fetchSessionsFromSupabase(clinicId: string): Promise<Session[]> {
  const supabase = getSupabaseClient() as any
  const { data, error } = await supabase
    .from("sessions")
    .select("*, session_documents(*)")
    .eq("clinic_id", clinicId)
    .order("date", { ascending: false })

  if (error) throw error

  return Promise.all(
    (data ?? []).map(async (row: any) => {
      const rawDocuments = ((row as { session_documents?: SessionDocumentRow[] }).session_documents ?? [])
      const attachments = await Promise.all(rawDocuments.map(mapDocumentRow))
      return mapSessionRow(row as SessionRow, attachments)
    }),
  )
}

export async function createSessionInSupabase(
  clinicId: string,
  session: Omit<Session, "id" | "clinicId" | "createdAt">,
  requestId?: string,
): Promise<Session> {
  const supabase = getSupabaseClient() as any
  const { data, error } = await supabase
    .from("sessions")
    .upsert({ ...mapSessionToInsert(session, clinicId), ...(requestId ? { id: requestId } : {}) })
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
  if (data.branchId !== undefined) payload.branch_id = data.branchId || null
  if (data.professionalName !== undefined) payload.professional_name = data.professionalName || null
  if (data.exerciseCategoryId !== undefined) payload.exercise_category_id = data.exerciseCategoryId || null
  if (data.exerciseSubcategoryId !== undefined) payload.exercise_subcategory_id = data.exerciseSubcategoryId || null
  if (data.date !== undefined) payload.date = data.date
  if (data.duration !== undefined) payload.duration = data.duration
  if (data.type !== undefined) payload.type = data.type
  if (data.notes !== undefined) payload.notes = data.notes
  if (data.templateUsed !== undefined) payload.template_used = data.templateUsed || null
  if (data.objectives !== undefined) payload.objectives = data.objectives
  if (data.techniques !== undefined) payload.techniques = data.techniques
  if (data.evolution !== undefined) payload.evolution = data.evolution
  if (data.measurements !== undefined) payload.measurements = data.measurements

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
  const { data: documents, error: docsError } = await supabase
    .from("session_documents")
    .select("url")
    .eq("session_id", id)

  if (docsError) throw docsError

  const { error } = await supabase.from("sessions").delete().eq("id", id)
  if (error) throw error

  const removablePaths = (documents ?? [])
    .map((doc: { url: string }) => doc.url)
    .filter((value: string) => isStoragePath(value))

  await Promise.all(
    removablePaths.map(async (path: string) => {
      try {
        await deleteDocumentFromStorage(path)
      } catch (storageError) {
        console.error("No se pudo eliminar archivo de Storage", storageError)
      }
    }),
  )
}
