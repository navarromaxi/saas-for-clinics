"use client"

import { useMemo, useState } from "react"
import { Pencil, Plus, Store, ToggleLeft, ToggleRight } from "lucide-react"
import { toast } from "sonner"
import { useClinic } from "@/lib/store"
import { getBranchLimitForPlan, getSubscriptionPlanLabel } from "@/lib/subscription"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/shared/async-button"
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
  const branchLimit = getBranchLimitForPlan(clinic.subscriptionPlan)
  const hasReachedBranchLimit = branchLimit !== null && branches.length >= branchLimit

  const openCreate = () => {
    if (hasReachedBranchLimit) {
      toast.error(`El plan ${getSubscriptionPlanLabel(clinic.subscriptionPlan)} permite hasta ${branchLimit} sucursales.`)
      return
    }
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

  const handleSave = async () => {
    const trimmedName = name.trim()
    if (!trimmedName) {
      toast.error("Ingresa un nombre para la sucursal")
      return
    }

    if (editingBranch) {
      await updateBranch(editingBranch.id, { name: trimmedName })
      toast.success("Sucursal actualizada")
    } else {
      try {
        await addBranch({
          name: trimmedName,
          schedule: clinic.schedule,
          isActive: true,
          isPrimary: false,
        })
        toast.success("Sucursal creada")
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "No se pudo crear la sucursal")
        return
      }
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
            <CardDescription>
              {branchLimit === null
                ? "Tu plan Premium permite crear todas las sucursales que necesites."
                : `El plan Basico incluye hasta ${branchLimit} sucursales.`}
            </CardDescription>
          </div>
          <Button onClick={openCreate} size="sm" disabled={hasReachedBranchLimit}>
            <Plus className="mr-2 h-4 w-4" />
            Nueva sucursal
          </Button>
        </div>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {branchLimit !== null ? (
          <div className="rounded-lg border border-dashed bg-muted/30 px-3 py-2 text-sm text-muted-foreground">
            Estas usando {branches.length} de {branchLimit} sucursales incluidas en el plan Basico.
          </div>
        ) : null}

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
                  onClick={async () => {
                    await updateBranch(branch.id, { isActive: !branch.isActive })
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
