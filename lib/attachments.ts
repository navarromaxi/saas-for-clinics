import type { Attachment } from "./types"

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result ?? ""))
    reader.onerror = () => reject(new Error("No se pudo leer el archivo"))
    reader.readAsDataURL(file)
  })
}

function detectAttachmentType(file: File): Attachment["type"] | null {
  if (file.type === "application/pdf") return "pdf"
  if (file.type.startsWith("image/")) return "image"
  return null
}

export async function filesToAttachments(files: FileList | null, idPrefix = "att"): Promise<Attachment[]> {
  if (!files || files.length === 0) return []

  const mapped = await Promise.all(
    Array.from(files).map(async (file) => {
      const type = detectAttachmentType(file)
      if (!type) return null

      const url = await readFileAsDataUrl(file)
      return {
        id: `${idPrefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        name: file.name,
        type,
        url,
        uploadedAt: new Date().toISOString().split("T")[0],
      } satisfies Attachment
    }),
  )

  return mapped.filter((item): item is Attachment => item !== null)
}
