"use client"

import { useMemo, useState } from "react"
import { Pencil, Plus, Power, PowerOff, Trash2 } from "lucide-react"
import { toast } from "sonner"
import { useClinic } from "@/lib/store"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/shared/async-button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import type { SessionType } from "@/lib/types"

const emptyForm = { name: "" }

export function SessionTypeSettings() {
  const { sessionTypes, addSessionType, updateSessionType, deleteSessionType } = useClinic()
  const [form, setForm] = useState(emptyForm)
  const [editingId, setEditingId] = useState<string | null>(null)

  const sortedSessionTypes = useMemo(
    () => [...sessionTypes].sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name)),
    [sessionTypes],
  )

  const resetForm = () => {
    setForm(emptyForm)
    setEditingId(null)
  }

  const handleSave = async () => {
    const name = form.name.trim()
    if (!name) {
      toast.error("Ingresa un nombre para el tipo de sesion")
      return
    }

    const duplicated = sortedSessionTypes.find((item) => item.name.toLowerCase() === name.toLowerCase() && item.id !== editingId)
    if (duplicated) {
      toast.error("Ya existe un tipo de sesion con ese nombre")
      return
    }

    if (editingId) {
      await updateSessionType(editingId, { name })
      toast.success("Tipo de sesion actualizado")
      resetForm()
      return
    }

    await addSessionType({
      name,
      isActive: true,
      sortOrder: sortedSessionTypes.length + 1,
    })
    toast.success("Tipo de sesion agregado")
    resetForm()
  }

  const handleEdit = (sessionType: SessionType) => {
    setEditingId(sessionType.id)
    setForm({ name: sessionType.name })
  }

  const handleToggle = async (sessionType: SessionType) => {
    await updateSessionType(sessionType.id, { isActive: !sessionType.isActive })
    toast.success(sessionType.isActive ? "Tipo desactivado" : "Tipo activado")
  }

  const handleDelete = async (sessionType: SessionType) => {
    await deleteSessionType(sessionType.id)
    toast.success("Tipo de sesion eliminado")
    if (editingId === sessionType.id) resetForm()
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Tipos de sesion</CardTitle>
        <CardDescription>Define los tipos de sesion disponibles para agendar.</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto_auto]">
          <Input
            value={form.name}
            onChange={(event) => setForm({ name: event.target.value })}
            placeholder="Ej: Hidroterapia"
          />
          <Button onClick={handleSave}>
            <Plus className="mr-2 h-4 w-4" />
            {editingId ? "Guardar" : "Agregar"}
          </Button>
          {editingId && (
            <Button variant="outline" onClick={resetForm}>Cancelar</Button>
          )}
        </div>

        <div className="flex flex-wrap gap-2">
          {sortedSessionTypes.map((sessionType) => (
            <div key={sessionType.id} className="inline-flex items-center gap-1 rounded-md border px-2 py-1">
              <Badge variant={sessionType.isActive ? "secondary" : "outline"} className="h-6">
                {sessionType.name}
              </Badge>
              <Button size="icon-sm" variant="ghost" onClick={() => handleEdit(sessionType)}>
                <Pencil className="h-3.5 w-3.5" />
              </Button>
              <Button size="icon-sm" variant="ghost" onClick={async () => await handleToggle(sessionType)}>
                {sessionType.isActive ? <PowerOff className="h-3.5 w-3.5" /> : <Power className="h-3.5 w-3.5" />}
              </Button>
              <Button size="icon-sm" variant="ghost" className="text-destructive" onClick={async () => await handleDelete(sessionType)}>
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  )
}

