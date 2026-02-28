"use client"

import { useState, useCallback, useEffect } from "react"
import Link from "next/link"
import { Plus } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { PageHeader } from "@/components/shared/page-header"
import { SearchInput } from "@/components/shared/search-input"
import { PatientTable } from "@/components/patients/patient-table"
import { ConfirmDialog } from "@/components/shared/confirm-dialog"
import { useClinic } from "@/lib/store"
import { toast } from "sonner"

export default function PacientesPage() {
  const PAGE_SIZE = 10
  const { searchPatients, patients, deletePatient } = useClinic()
  const [search, setSearch] = useState("")
  const [statusFilter, setStatusFilter] = useState("todos")
  const [deleteId, setDeleteId] = useState<string | null>(null)
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE)

  const handleSearch = useCallback((value: string) => {
    setSearch(value)
  }, [])

  let filtered = search ? searchPatients(search) : patients
  if (statusFilter !== "todos") {
    filtered = filtered.filter((p) => p.status === statusFilter)
  }
  const visiblePatients = filtered.slice(0, visibleCount)

  useEffect(() => {
    setVisibleCount(PAGE_SIZE)
  }, [search, statusFilter])

  const handleDelete = () => {
    if (deleteId) {
      deletePatient(deleteId)
      toast.success("Paciente eliminado")
      setDeleteId(null)
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Pacientes" description="Gestion de pacientes de la clinica">
        <Button asChild>
          <Link href="/pacientes/nuevo">
            <Plus className="mr-2 h-4 w-4" />
            Nuevo paciente
          </Link>
        </Button>
      </PageHeader>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <SearchInput
          placeholder="Buscar por cedula, nombre..."
          onSearch={handleSearch}
          className="sm:max-w-sm"
        />
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="w-40">
            <SelectValue placeholder="Estado" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="todos">Todos</SelectItem>
            <SelectItem value="activo">Activos</SelectItem>
            <SelectItem value="inactivo">Inactivos</SelectItem>
            <SelectItem value="alta">Alta</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <PatientTable patients={visiblePatients} onDelete={(id) => setDeleteId(id)} />

      {filtered.length > visiblePatients.length && (
        <div className="flex justify-center">
          <Button variant="outline" onClick={() => setVisibleCount((prev) => prev + PAGE_SIZE)}>
            Cargar 10 mas
          </Button>
        </div>
      )}

      <ConfirmDialog
        open={!!deleteId}
        onOpenChange={(open) => !open && setDeleteId(null)}
        title="Eliminar paciente"
        description="Esta accion no se puede deshacer. Se eliminara toda la informacion del paciente."
        confirmLabel="Eliminar"
        onConfirm={handleDelete}
        variant="destructive"
      />
    </div>
  )
}
