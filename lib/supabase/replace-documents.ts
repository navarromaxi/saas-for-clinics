import type { Attachment } from "@/lib/types"
import { getSupabaseClient } from "./client"
import { deleteDocumentFromStorage, isStoragePath } from "./storage"

// Save replacement references before removing old ones. Retrying after a lost
// response reuses the document IDs already associated with each storage path.
export async function replaceDocuments(
  table: "patient_documents" | "session_documents",
  ownerColumn: "patient_id" | "session_id",
  clinicId: string,
  ownerId: string,
  attachments: Attachment[],
) {
  const supabase = getSupabaseClient() as any
  const { data, error: readError } = await supabase.from(table)
    .select("id,url").eq("clinic_id", clinicId).eq(ownerColumn, ownerId)
  if (readError) throw readError
  const existing = (data ?? []) as { id: string; url: string }[]

  const payload = attachments.map((attachment) => {
    const url = attachment.storagePath ?? attachment.url
    return {
      id: existing?.find((document) => document.url === url)?.id ?? crypto.randomUUID(),
      clinic_id: clinicId,
      [ownerColumn]: ownerId,
      name: attachment.name,
      type: attachment.type,
      url,
      uploaded_at: attachment.uploadedAt || new Date().toISOString().slice(0, 10),
    }
  })
  if (payload.length) {
    const { error } = await supabase.from(table).upsert(payload)
    if (error) throw error
  }

  const retainedIds = new Set(payload.map((document) => document.id))
  const removed = (existing ?? []).filter((document) => !retainedIds.has(document.id))
  if (!removed.length) return
  const { error } = await supabase.from(table).delete()
    .eq("clinic_id", clinicId).eq(ownerColumn, ownerId).in("id", removed.map((document) => document.id))
  if (error) throw error

  const retainedPaths = new Set(payload.map((document) => document.url))
  await Promise.all(removed.map(async ({ url }) => {
    if (!isStoragePath(url) || retainedPaths.has(url)) return
    try { await deleteDocumentFromStorage(url) }
    catch (error) { console.error("No se pudo limpiar el archivo de Storage", error) }
  }))
}
