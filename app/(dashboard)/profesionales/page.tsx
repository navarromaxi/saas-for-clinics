"use client"

import { useResettableState } from "@/hooks/use-resettable-state"

import { useMemo, useState } from "react"
import { Pencil, Plus, Stethoscope, ToggleLeft, ToggleRight, Trash2 } from "lucide-react"
import { toast } from "sonner"
import { PageHeader } from "@/components/shared/page-header"
import { Button } from "@/components/shared/async-button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Badge } from "@/components/ui/badge"
import { SearchInput } from "@/components/shared/search-input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { useClinic } from "@/lib/store"
import { getProfessionalDisplayName } from "@/lib/professionals"
import type { Professional } from "@/lib/types"

type DraftProfessional = {
  firstName: string
  lastName: string
  role: string
  specialty: string
  phone: string
  email: string
  notes: string
  isActive: boolean
}

const emptyDraft: DraftProfessional = {
  firstName: "",
  lastName: "",
  role: "",
  specialty: "",
  phone: "",
  email: "",
  notes: "",
  isActive: true,
}

export default function ProfesionalesPage() {
  const PAGE_SIZE = 10
  const { professionals, addProfessional, updateProfessional, deleteProfessional, clinic } = useClinic()
  const [open, setOpen] = useState(false)
  const [editingProfessional, setEditingProfessional] = useState<Professional | null>(null)
  const [draft, setDraft] = useState<DraftProfessional>(emptyDraft)
  const [search, setSearch] = useState("")
  const [statusFilter, setStatusFilter] = useState("todos")
  const [visibleCount, setVisibleCount] = useResettableState(JSON.stringify([search, statusFilter]), PAGE_SIZE)


  const sortedProfessionals = useMemo(
    () =>
      [...professionals].sort((a, b) =>
        `${a.lastName} ${a.firstName}`.localeCompare(`${b.lastName} ${b.firstName}`),
      ),
    [professionals],
  )
  const filteredProfessionals = useMemo(() => {
    const normalized = search.trim().toLocaleLowerCase("es-UY")
    return sortedProfessionals.filter((professional) => {
      const matchesSearch = !normalized || `${professional.firstName} ${professional.lastName} ${professional.role} ${professional.specialty ?? ""}`.toLocaleLowerCase("es-UY").includes(normalized)
      const matchesStatus = statusFilter === "todos" || (statusFilter === "activos" ? professional.isActive : !professional.isActive)
      return matchesSearch && matchesStatus
    })
  }, [search, sortedProfessionals, statusFilter])
  const visibleProfessionals = filteredProfessionals.slice(0, visibleCount)
  

  const openCreate = () => {
    setEditingProfessional(null)
    setDraft(emptyDraft)
    setOpen(true)
  }

  const openEdit = (professional: Professional) => {
    setEditingProfessional(professional)
    setDraft({
      firstName: professional.firstName,
      lastName: professional.lastName,
      role: professional.role,
      specialty: professional.specialty ?? "",
      phone: professional.phone ?? "",
      email: professional.email ?? "",
      notes: professional.notes ?? "",
      isActive: professional.isActive,
    })
    setOpen(true)
  }

  const handleSave = async () => {
    if (!draft.firstName.trim() || !draft.lastName.trim() || !draft.role.trim()) {
      toast.error("Completa nombre, apellido y cargo del profesional")
      return
    }

    if (editingProfessional) {
      await updateProfessional(editingProfessional.id, draft)
      toast.success("Profesional actualizado")
    } else {
      await addProfessional(draft)
      toast.success("Profesional agregado")
    }

    setOpen(false)
    setEditingProfessional(null)
    setDraft(emptyDraft)
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Profesionales"
        description={`Gestiona los profesionales de ${clinic.name} y reutilizalos en agenda y consultas.`}
      >
        <Button onClick={openCreate}>
          <Plus className="mr-2 h-4 w-4" />
          Nuevo profesional
        </Button>
      </PageHeader>

      <div className="flex flex-col gap-3 rounded-2xl border bg-muted/20 p-3 sm:flex-row sm:items-center">
        <SearchInput placeholder="Buscar por nombre, cargo o especialidad..." onSearch={setSearch} className="sm:max-w-sm" />
        <Select value={statusFilter} onValueChange={setStatusFilter}><SelectTrigger className="w-full rounded-xl bg-background sm:w-[180px]"><SelectValue placeholder="Estado" /></SelectTrigger><SelectContent><SelectItem value="todos">Todos los estados</SelectItem><SelectItem value="activos">Activos</SelectItem><SelectItem value="inactivos">Inactivos</SelectItem></SelectContent></Select>
        <span className="text-sm text-muted-foreground sm:ml-auto">{filteredProfessionals.length} profesional{filteredProfessionals.length === 1 ? "" : "es"}</span>
      </div>

      <Card className="overflow-hidden border-border/70 shadow-sm">
        <CardHeader>
          <CardTitle>Equipo clínico</CardTitle>
          <CardDescription>
            Crea la base de profesionales para elegirlos desde turnos y registros clínicos.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {filteredProfessionals.length === 0 ? (
            <div className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
              Todavía no hay profesionales cargados.
            </div>
          ) : (
            visibleProfessionals.map((professional) => (
              <div key={professional.id} className="flex items-start justify-between rounded-xl border border-border/70 p-4 transition-colors hover:bg-muted/30">
                <div className="flex items-start gap-3">
                  <div className="rounded-full bg-primary/10 p-2 text-primary">
                    <Stethoscope className="h-4 w-4" />
                  </div>
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-medium">{getProfessionalDisplayName(professional)}</p>
                      <Badge variant={professional.isActive ? "default" : "outline"}>
                        {professional.isActive ? "Activo" : "Inactivo"}
                      </Badge>
                    </div>
                    <p className="text-sm text-muted-foreground">{professional.role}</p>
                    <div className="flex flex-wrap gap-3 text-xs text-muted-foreground">
                      {professional.specialty ? <span>Especialidad: {professional.specialty}</span> : null}
                      {professional.phone ? <span>Tel: {professional.phone}</span> : null}
                      {professional.email ? <span>{professional.email}</span> : null}
                    </div>
                    {professional.notes ? <p className="text-sm text-muted-foreground">{professional.notes}</p> : null}
                  </div>
                </div>
                <div className="flex items-center gap-1">
                  <Button
                    size="icon"
                    variant="ghost"
                    onClick={async () => await updateProfessional(professional.id, { isActive: !professional.isActive })}
                  >
                    {professional.isActive ? <ToggleRight className="h-4 w-4" /> : <ToggleLeft className="h-4 w-4" />}
                    <span className="sr-only">Cambiar estado</span>
                  </Button>
                  <Button size="icon" variant="ghost" onClick={() => openEdit(professional)}>
                    <Pencil className="h-4 w-4" />
                    <span className="sr-only">Editar profesional</span>
                  </Button>
                  <Button
                    size="icon"
                    variant="ghost"
                    className="text-destructive"
                    onClick={async () => {
                      await deleteProfessional(professional.id)
                      toast.success("Profesional eliminado")
                    }}
                  >
                    <Trash2 className="h-4 w-4" />
                    <span className="sr-only">Eliminar profesional</span>
                  </Button>
                </div>
              </div>
            ))
          )}
          {filteredProfessionals.length > visibleProfessionals.length ? (
            <div className="flex justify-center pt-2">
              <Button variant="outline" onClick={() => setVisibleCount((prev) => prev + PAGE_SIZE)}>
                Cargar 10 más
              </Button>
            </div>
          ) : null}
        </CardContent>
      </Card>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>{editingProfessional ? "Editar profesional" : "Nuevo profesional"}</DialogTitle>
          </DialogHeader>
          <div className="grid gap-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Nombre</Label>
                <Input value={draft.firstName} onChange={(event) => setDraft((prev) => ({ ...prev, firstName: event.target.value }))} />
              </div>
              <div className="space-y-1.5">
                <Label>Apellido</Label>
                <Input value={draft.lastName} onChange={(event) => setDraft((prev) => ({ ...prev, lastName: event.target.value }))} />
              </div>
              <div className="space-y-1.5">
                <Label>Cargo / rol</Label>
                <Input value={draft.role} onChange={(event) => setDraft((prev) => ({ ...prev, role: event.target.value }))} placeholder="Ej: Odontóloga general" />
              </div>
              <div className="space-y-1.5">
                <Label>Especialidad</Label>
                <Input value={draft.specialty} onChange={(event) => setDraft((prev) => ({ ...prev, specialty: event.target.value }))} placeholder="Opcional" />
              </div>
              <div className="space-y-1.5">
                <Label>Teléfono</Label>
                <Input value={draft.phone} onChange={(event) => setDraft((prev) => ({ ...prev, phone: event.target.value }))} />
              </div>
              <div className="space-y-1.5">
                <Label>Email</Label>
                <Input value={draft.email} onChange={(event) => setDraft((prev) => ({ ...prev, email: event.target.value }))} />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Notas</Label>
              <Textarea value={draft.notes} onChange={(event) => setDraft((prev) => ({ ...prev, notes: event.target.value }))} rows={3} />
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                Cancelar
              </Button>
              <Button type="button" onClick={handleSave}>
                {editingProfessional ? "Guardar cambios" : "Crear profesional"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
