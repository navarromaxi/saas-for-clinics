"use client"

import { useMemo, useState } from "react"
import { Pencil, Plus, Store, ToggleLeft, ToggleRight } from "lucide-react"
import { toast } from "sonner"
import { useClinic } from "@/lib/store"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Badge } from "@/components/ui/badge"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"

export function BranchSettings() {
  const { branches, clinic, addBranch, updateBranch } = useClinic()
  const [open, setOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [name, setName] = useState("")

  const editingBranch = useMemo(
    () => branches.find((branch) => branch.id === editingId) ?? null,
    [branches, editingId],
  )

  const openCreate = () => {
    setEditingId(null)
    setName("")
    setOpen(true)
  }

  const openEdit = (branchId: string) => {
    const branch = branches.find((item) => item.id === branchId)
    if (!branch) return
    setEditingId(branch.id)
    setName(branch.name)
    setOpen(true)
  }

  const handleSave = () => {
    const trimmedName = name.trim()
    if (!trimmedName) {
      toast.error("Ingresa un nombre para la sucursal")
      return
    }

    if (editingBranch) {
      updateBranch(editingBranch.id, { name: trimmedName })
      toast.success("Sucursal actualizada")
    } else {
      addBranch({
        name: trimmedName,
        schedule: clinic.schedule,
        isActive: true,
        isPrimary: false,
      })
      toast.success("Sucursal creada")
    }

    setOpen(false)
    setEditingId(null)
    setName("")
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between gap-3">
          <div>
            <CardTitle>Sucursales</CardTitle>
            <CardDescription>Gestiona las sedes que tendran agenda propia dentro de la clinica</CardDescription>
          </div>
          <Button onClick={openCreate} size="sm">
            <Plus className="mr-2 h-4 w-4" />
            Nueva sucursal
          </Button>
        </div>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {branches.map((branch) => (
          <div key={branch.id} className="flex items-center justify-between rounded-lg border p-3">
            <div className="flex min-w-0 items-center gap-3">
              <div className="rounded-full bg-primary/10 p-2 text-primary">
                <Store className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <p className="truncate font-medium">{branch.name}</p>
                <div className="mt-1 flex flex-wrap gap-2">
                  {branch.isPrimary ? <Badge variant="secondary">Principal</Badge> : null}
                  <Badge variant={branch.isActive ? "default" : "outline"}>
                    {branch.isActive ? "Activa" : "Inactiva"}
                  </Badge>
                  {branch.googleCalendarConnected ? (
                    <Badge variant="outline">
                      Google: {branch.googleCalendarSummary ?? "Conectado"}
                    </Badge>
                  ) : null}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-1">
              <Button size="icon" variant="ghost" onClick={() => openEdit(branch.id)}>
                <Pencil className="h-4 w-4" />
                <span className="sr-only">Editar sucursal</span>
              </Button>
              {!branch.isPrimary ? (
                <Button
                  size="icon"
                  variant="ghost"
                  onClick={() => {
                    updateBranch(branch.id, { isActive: !branch.isActive })
                    toast.success(branch.isActive ? "Sucursal desactivada" : "Sucursal activada")
                  }}
                >
                  {branch.isActive ? <ToggleRight className="h-4 w-4" /> : <ToggleLeft className="h-4 w-4" />}
                  <span className="sr-only">{branch.isActive ? "Desactivar sucursal" : "Activar sucursal"}</span>
                </Button>
              ) : null}
            </div>
          </div>
        ))}

        <Dialog open={open} onOpenChange={setOpen}>
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle>{editingBranch ? "Editar sucursal" : "Nueva sucursal"}</DialogTitle>
            </DialogHeader>
            <div className="flex flex-col gap-4">
              <div className="flex flex-col gap-1.5">
                <Label>Nombre de la sucursal</Label>
                <Input
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  placeholder="Ej: Sucursal Centro"
                />
              </div>
              <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                  Cancelar
                </Button>
                <Button type="button" onClick={handleSave}>
                  {editingBranch ? "Guardar cambios" : "Crear sucursal"}
                </Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>
      </CardContent>
    </Card>
  )
}
