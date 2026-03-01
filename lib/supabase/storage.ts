import type { Attachment } from "@/lib/types"
import { getSupabaseClient } from "./client"

const DEFAULT_BUCKET = "clinic-documents"
const SIGNED_URL_TTL_SECONDS = 60 * 60 * 24 * 7

function getBucketName() {
  return process.env.NEXT_PUBLIC_SUPABASE_DOCUMENTS_BUCKET || DEFAULT_BUCKET
}

function sanitizeFileName(name: string) {
  return name
    .normalize("NFKD")
    .replace(/[^\w.\-]/g, "_")
    .replace(/_+/g, "_")
}

function detectAttachmentType(file: File): Attachment["type"] | null {
  if (file.type === "application/pdf") return "pdf"
  if (file.type.startsWith("image/")) return "image"
  return null
}

export function isStoragePath(value: string) {
  return !/^https?:\/\//i.test(value) && !/^data:/i.test(value) && !/^blob:/i.test(value)
}

export async function getSignedDocumentUrl(pathOrUrl: string): Promise<string> {
  if (!isStoragePath(pathOrUrl)) return pathOrUrl

  const supabase = getSupabaseClient() as any
  const bucket = getBucketName()
  const { data, error } = await supabase.storage.from(bucket).createSignedUrl(pathOrUrl, SIGNED_URL_TTL_SECONDS)
  if (error || !data?.signedUrl) {
    throw error ?? new Error("No se pudo firmar la URL del documento")
  }
  return data.signedUrl
}

export async function deleteDocumentFromStorage(pathOrUrl: string): Promise<void> {
  if (!isStoragePath(pathOrUrl)) return

  const supabase = getSupabaseClient() as any
  const bucket = getBucketName()
  const { error } = await supabase.storage.from(bucket).remove([pathOrUrl])
  if (error) throw error
}

export async function uploadFilesToStorage(
  files: FileList | null,
  clinicId: string,
  scope: "patients" | "sessions" | "clinic" | "reports" | "payments",
  idPrefix = "att",
): Promise<Attachment[]> {
  if (!files || files.length === 0) return []

  const supabase = getSupabaseClient() as any
  const bucket = getBucketName()

  const uploaded = await Promise.all(
    Array.from(files).map(async (file) => {
      const type = detectAttachmentType(file)
      if (!type) return null

      const safeName = sanitizeFileName(file.name)
      const objectPath = `${clinicId}/${scope}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}-${safeName}`

      const { error: uploadError } = await supabase.storage
        .from(bucket)
        .upload(objectPath, file, { upsert: false, contentType: file.type || undefined })

      if (uploadError) {
        throw uploadError
      }

      const signedUrl = await getSignedDocumentUrl(objectPath)

      const attachment: Attachment = {
        id: `${idPrefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        name: file.name,
        type,
        url: signedUrl,
        storagePath: objectPath,
        uploadedAt: new Date().toISOString().split("T")[0],
      }

      return attachment
    }),
  )

  return uploaded.filter((item): item is NonNullable<typeof item> => item !== null)
}
