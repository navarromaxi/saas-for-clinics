"use client"

import { useEffect, useState, type ChangeEvent } from "react"
import { Paperclip, X } from "lucide-react"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Button } from "@/components/shared/async-button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { toast } from "sonner"
import type { Attachment, PatientReport } from "@/lib/types"
import { useClinic } from "@/lib/store"
import { filesToAttachments } from "@/lib/attachments"
import { isSupabaseConfigured } from "@/lib/supabase/client"
import { deleteDocumentFromStorage, uploadFilesToStorage } from "@/lib/supabase/storage"

interface PatientReportDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  initialDiagnosis?: string
  onSubmit: (data: Omit<PatientReport, "id" | "clinicId" | "patientId" | "createdAt"> & { attachments: Attachment[] }) => Promise<void>
}

export function PatientReportDialog({ open, onOpenChange, initialDiagnosis = "", onSubmit }: PatientReportDialogProps) {
  const { clinic } = useClinic()
  const supabaseEnabled = isSupabaseConfigured()
  const [diagnosis, setDiagnosis] = useState(initialDiagnosis)
  const [additionalDetails, setAdditionalDetails] = useState("")
  const [attachments, setAttachments] = useState<Attachment[]>([])
  const [uploading, setUploading] = useState(false)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!open) return
    setDiagnosis(initialDiagnosis)
    setAdditionalDetails("")
    setAttachments([])
  }, [initialDiagnosis, open])

  const handleFilesSelected = async (event: ChangeEvent<HTMLInputElement>) => {
    try {
      setUploading(true)
      const uploaded = supabaseEnabled
        ? await uploadFilesToStorage(event.target.files, clinic.id, "reports", "rep-att")
        : await filesToAttachments(event.target.files, "rep-att")

      if (uploaded.length === 0) {
        toast.error("Solo se permiten archivos PDF o imagenes")
        return
      }

      setAttachments(uploaded.slice(0, 1))
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo cargar el adjunto")
    } finally {
      setUploading(false)
      event.target.value = ""
    }
  }

  const removeAttachment = async (id: string) => {
    const target = attachments.find((att) => att.id === id)
    setAttachments((prev) => prev.filter((att) => att.id !== id))

    if (supabaseEnabled && target?.storagePath) {
      try {
        await deleteDocumentFromStorage(target.storagePath)
      } catch (error) {
        console.error("No se pudo eliminar adjunto del informe", error)
      }
    }
  }

  const handleSave = async () => {
    try {
      setSaving(true)
      await onSubmit({
        date: new Date().toISOString().split("T")[0],
        diagnosis: diagnosis.trim(),
        additionalDetails: additionalDetails.trim(),
        attachments,
      })
      onOpenChange(false)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo crear el informe")
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Emitir informe</DialogTitle>
        </DialogHeader>

        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <Label>Diagnostico</Label>
            <Textarea
              rows={3}
              value={diagnosis}
              onChange={(e) => setDiagnosis(e.target.value)}
              placeholder="Diagnostico o motivo del informe..."
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <Label>Detalles adicionales</Label>
            <Textarea
              rows={4}
              value={additionalDetails}
              onChange={(e) => setAdditionalDetails(e.target.value)}
              placeholder="Observaciones, recomendaciones o evolucion resumida..."
            />
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor="patientReportAttachment">Adjunto (opcional)</Label>
            <Input
              id="patientReportAttachment"
              type="file"
              accept=".pdf,image/*"
              disabled={uploading || saving}
              onChange={handleFilesSelected}
            />
            <p className="text-xs text-muted-foreground">
              {uploading ? "Subiendo adjunto..." : "Puedes adjuntar una imagen o PDF para acompanar el informe."}
            </p>

            {attachments.map((attachment) => (
              <div key={attachment.id} className="flex items-center justify-between rounded-md border bg-muted/40 px-3 py-2 text-sm">
                <a href={attachment.url} target="_blank" rel="noreferrer" className="flex items-center gap-2 hover:underline">
                  <Paperclip className="h-4 w-4 text-muted-foreground" />
                  {attachment.name}
                </a>
                <Button type="button" variant="ghost" size="icon-sm" onClick={() => void removeAttachment(attachment.id)}>
                  <X className="h-4 w-4" />
                </Button>
              </div>
            ))}
          </div>

          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>
              Cancelar
            </Button>
            <Button type="button" onClick={async () => void await handleSave()} disabled={saving || uploading}>
              {saving ? "Guardando..." : "Crear informe"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
