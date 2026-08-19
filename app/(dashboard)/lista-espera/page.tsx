"use client"

import { useState, useCallback, useEffect, useMemo } from "react"
import { useRouter } from "next/navigation"
import { Plus } from "lucide-react"
import { Button } from "@/components/ui/button"
import { PageHeader } from "@/components/shared/page-header"
import { WaitingListTable } from "@/components/waiting-list/waiting-list-table"
import { WaitingListForm } from "@/components/waiting-list/waiting-list-form"
import { ConfirmDialog } from "@/components/shared/confirm-dialog"
import { useClinic } from "@/lib/store"
import { toast } from "sonner"
import { SearchInput } from "@/components/shared/search-input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"

export default function ListaEsperaPage() {
  const PAGE_SIZE = 10
  const router = useRouter()
  const { waitingList, patients, addToWaitingList, updateWaitingListEntry, removeFromWaitingList } = useClinic()
  const [formOpen, setFormOpen] = useState(false)
  const [deleteId, setDeleteId] = useState<string | null>(null)
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE)
  const [search, setSearch] = useState("")
  const [statusFilter, setStatusFilter] = useState("todos")
  const [priorityFilter, setPriorityFilter] = useState("todas")

  const sortedEntries = [...waitingList].sort((a, b) => {
    const priorityOrder = { alta: 0, media: 1, baja: 2 }
    return priorityOrder[a.priority] - priorityOrder[b.priority]
  })
  const filteredEntries = useMemo(() => {
    const normalized = search.trim().toLocaleLowerCase("es-UY")
    return sortedEntries.filter((entry) => {
      const patient = patients.find((item) => item.id === entry.patientId)
      const name = patient ? `${patient.firstName} ${patient.lastName}` : entry.contactName ?? ""
      const matchesSearch = !normalized || `${name} ${entry.contactPhone ?? ""} ${entry.reason}`.toLocaleLowerCase("es-UY").includes(normalized)
      return matchesSearch && (statusFilter === "todos" || entry.status === statusFilter) && (priorityFilter === "todas" || entry.priority === priorityFilter)
    })
  }, [patients, priorityFilter, search, sortedEntries, statusFilter])
  const visibleEntries = filteredEntries.slice(0, visibleCount)
  useEffect(() => setVisibleCount(PAGE_SIZE), [search, statusFilter, priorityFilter])

  const handleContact = useCallback(
    (id: string) => {
      updateWaitingListEntry(id, { status: "contactado" })
      toast.success("Paciente marcado como contactado")
    },
    [updateWaitingListEntry]
  )

  const handleAssign = useCallback(
    (id: string) => {
      updateWaitingListEntry(id, { status: "asignado" })
      toast.success("Paciente asignado. Redirigiendo a la agenda...")
      router.push("/agenda")
    },
    [updateWaitingListEntry, router]
  )

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Lista de espera"
        description="Pacientes esperando turno o cambio de horario"
      >
        <Button onClick={() => setFormOpen(true)}>
          <Plus className="mr-2 h-4 w-4" />
          Agregar paciente
        </Button>
      </PageHeader>

      <div className="flex flex-col gap-3 rounded-2xl border bg-muted/20 p-3 lg:flex-row lg:items-center">
        <SearchInput placeholder="Buscar paciente, teléfono o motivo..." onSearch={setSearch} className="lg:max-w-sm" />
        <Select value={statusFilter} onValueChange={setStatusFilter}><SelectTrigger className="w-full rounded-xl bg-background lg:w-[190px]"><SelectValue placeholder="Estado" /></SelectTrigger><SelectContent><SelectItem value="todos">Todos los estados</SelectItem><SelectItem value="esperando">Esperando</SelectItem><SelectItem value="contactado">Contactado</SelectItem><SelectItem value="asignado">Asignado</SelectItem></SelectContent></Select>
        <Select value={priorityFilter} onValueChange={setPriorityFilter}><SelectTrigger className="w-full rounded-xl bg-background lg:w-[160px]"><SelectValue placeholder="Prioridad" /></SelectTrigger><SelectContent><SelectItem value="todas">Todas las prioridades</SelectItem><SelectItem value="alta">Alta</SelectItem><SelectItem value="media">Media</SelectItem><SelectItem value="baja">Baja</SelectItem></SelectContent></Select>
        <span className="text-sm text-muted-foreground lg:ml-auto">{filteredEntries.length} resultado{filteredEntries.length === 1 ? "" : "s"}</span>
      </div>

      <WaitingListTable
        entries={visibleEntries}
        onDelete={(id) => setDeleteId(id)}
        onContact={handleContact}
        onAssign={handleAssign}
      />

      {filteredEntries.length > visibleEntries.length ? (
        <div className="flex justify-center">
          <Button variant="outline" onClick={() => setVisibleCount((prev) => prev + PAGE_SIZE)}>
            Cargar 10 más
          </Button>
        </div>
      ) : null}

      <WaitingListForm
        open={formOpen}
        onOpenChange={setFormOpen}
        onSubmit={(data) => {
          addToWaitingList({ ...data, status: "esperando" })
          toast.success("Paciente agregado a la lista de espera")
        }}
      />

      <ConfirmDialog
        open={!!deleteId}
        onOpenChange={(open) => !open && setDeleteId(null)}
        title="Eliminar de la lista"
        description="Se eliminara al paciente de la lista de espera."
        confirmLabel="Eliminar"
        onConfirm={() => {
          if (deleteId) {
            removeFromWaitingList(deleteId)
            toast.success("Paciente eliminado de la lista de espera")
            setDeleteId(null)
          }
        }}
        variant="destructive"
      />
    </div>
  )
}
