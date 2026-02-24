"use client"

import { useState, type ChangeEvent } from "react"
import { isValid, parseISO } from "date-fns"
import { Paperclip, X } from "lucide-react"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Label } from "@/components/ui/label"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Button } from "@/components/ui/button"
import { filesToAttachments } from "@/lib/attachments"
import type { Attachment, Session } from "@/lib/types"
import { toast } from "sonner"

interface SessionEditDialogProps {
  open: boolean
  session: Session | null
  onOpenChange: (open: boolean) => void
  onSave: (sessionId: string, data: Partial<Session>) => void
}

function createInitialForm(session: Session | null) {
  return {
    date: session?.date ?? "",
    duration: session?.duration ?? 45,
    type: session?.type ?? "Sesion de tratamiento",
    objectives: session?.objectives ?? "",
    techniques: session?.techniques ?? "",
    evolution: session?.evolution ?? "",
    notes: session?.notes ?? "",
  }
}

export function SessionEditDialog({ open, session, onOpenChange, onSave }: SessionEditDialogProps) {
  const [form, setForm] = useState(() => createInitialForm(session))
  const [attachments, setAttachments] = useState<Attachment[]>(() =>
    Array.isArray(session?.attachments) ? session.attachments : [],
  )

  const handleFilesSelected = async (event: ChangeEvent<HTMLInputElement>) => {
    const newAttachments = await filesToAttachments(event.target.files, "ses-att")
    if (newAttachments.length === 0) {
      toast.error("Solo se permiten archivos PDF o imagenes")
      return
    }
    setAttachments((prev) => [...prev, ...newAttachments])
    event.target.value = ""
  }

  const removeAttachment = (id: string) => {
    setAttachments((prev) => prev.filter((att) => att.id !== id))
  }

  const handleSave = () => {
    if (!session) return
    if (!form.date || !form.type || form.duration <= 0) {
      toast.error("Completa fecha, tipo y duracion para guardar")
      return
    }
    if (form.duration < 15 || form.duration > 240) {
      toast.error("La duracion debe estar entre 15 y 240 minutos")
      return
    }

    const sessionDate = parseISO(form.date)
    if (!isValid(sessionDate)) {
      toast.error("La fecha ingresada no es valida")
      return
    }

    onSave(session.id, {
      date: form.date,
      duration: Number(form.duration) || 0,
      type: form.type,
      objectives: form.objectives,
      techniques: form.techniques,
      evolution: form.evolution,
      notes: form.notes,
      attachments,
    })
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Editar sesion</DialogTitle>
        </DialogHeader>

        <div className="flex flex-col gap-4">
          <div className="grid grid-cols-3 gap-3">
            <div className="flex flex-col gap-1.5">
              <Label>Fecha *</Label>
              <Input
                type="date"
                value={form.date}
                onChange={(e) => setForm((prev) => ({ ...prev, date: e.target.value }))}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label>Duracion *</Label>
              <Input
                type="number"
                min={1}
                value={form.duration}
                onChange={(e) => setForm((prev) => ({ ...prev, duration: Number(e.target.value) }))}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label>Tipo *</Label>
              <Select
                value={form.type}
                onValueChange={(value) => setForm((prev) => ({ ...prev, type: value }))}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="Sesion de tratamiento">Sesion de tratamiento</SelectItem>
                  <SelectItem value="Evaluacion inicial">Evaluacion inicial</SelectItem>
                  <SelectItem value="Control">Control</SelectItem>
                  <SelectItem value="Alta">Alta</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <Label>Objetivos</Label>
            <Textarea rows={2} value={form.objectives} onChange={(e) => setForm((prev) => ({ ...prev, objectives: e.target.value }))} />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label>Tecnicas</Label>
            <Textarea rows={2} value={form.techniques} onChange={(e) => setForm((prev) => ({ ...prev, techniques: e.target.value }))} />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label>Evolucion</Label>
            <Textarea rows={2} value={form.evolution} onChange={(e) => setForm((prev) => ({ ...prev, evolution: e.target.value }))} />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label>Notas</Label>
            <Textarea rows={2} value={form.notes} onChange={(e) => setForm((prev) => ({ ...prev, notes: e.target.value }))} />
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor="sessionEditDocuments">Cargar documentos (opcional)</Label>
            <Input
              id="sessionEditDocuments"
              type="file"
              accept=".pdf,image/*"
              multiple
              onChange={handleFilesSelected}
            />
            <p className="text-xs text-muted-foreground">Puedes agregar imagenes o PDF y quitar los existentes.</p>

            {attachments.length > 0 && (
              <div className="mt-1 flex flex-col gap-2">
                {attachments.map((att) => (
                  <div key={att.id} className="flex items-center justify-between rounded-md border bg-muted/40 px-3 py-2 text-sm">
                    <a href={att.url} target="_blank" rel="noreferrer" className="flex items-center gap-2 text-foreground hover:underline">
                      <Paperclip className="h-4 w-4 text-muted-foreground" />
                      {att.name}
                    </a>
                    <Button type="button" variant="ghost" size="icon-sm" onClick={() => removeAttachment(att.id)}>
                      <X className="h-4 w-4" />
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="button" onClick={handleSave}>
              Guardar cambios
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
