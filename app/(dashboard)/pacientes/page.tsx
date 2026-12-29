"use client"

import { useState, useCallback, useEffect, useRef } from "react"
import Link from "next/link"
import { Plus } from "lucide-react"
import { Button } from "@/components/shared/async-button"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { PageHeader } from "@/components/shared/page-header"
import { SearchInput } from "@/components/shared/search-input"
import { PatientTable } from "@/components/patients/patient-table"
import { ConfirmDialog } from "@/components/shared/confirm-dialog"
import { useClinic } from "@/lib/store"
import { isSupabaseConfigured } from "@/lib/supabase/client"
import { useRemoteQuery } from "@/hooks/use-remote-query"
import { DataLoadState } from "@/components/shared/data-load-state"
import { fetchPatientsPageFromSupabase } from "@/lib/supabase/patients"
import type { Patient } from "@/lib/types"
import { toast } from "sonner"
import { getClinicSpecialtyConfig } from "@/lib/clinic-specialties"

export default function PacientesPage() {
  const PAGE_SIZE = 10
  const supabaseEnabled = isSupabaseConfigured()
  const { clinic, authReady, isAuthenticated, searchPatients, patients, deletePatient, dataRevision } = useClinic()
  const specialty = getClinicSpecialtyConfig(clinic.clinicType)
  const [search, setSearch] = useState("")
  const [statusFilter, setStatusFilter] = useState("todos")
  const [deleteId, setDeleteId] = useState<string | null>(null)
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE)
  const [extraPage, setExtraPage] = useState<{ key: string; patients: Patient[] }>({ key: "", patients: [] })
  const [deletedIds, setDeletedIds] = useState<string[]>([])
  const [loadingMore, setLoadingMore] = useState(false)
  const query = useCallback(() => fetchPatientsPageFromSupabase({
    clinicId: clinic.id, from: 0, to: PAGE_SIZE - 1, search, status: statusFilter as Patient["status"] | "todos",
  }), [clinic.id, search, statusFilter])
  const queryKey = JSON.stringify([clinic.id, search, statusFilter, dataRevision])
  const page = useRemoteQuery(queryKey, query, supabaseEnabled && authReady && isAuthenticated)
  const firstPage = page.data
  const latestPage = useRef(firstPage)
  useEffect(() => { latestPage.current = firstPage }, [firstPage])
  const pagedPatients = [...(firstPage?.patients ?? []), ...(extraPage.key === queryKey ? extraPage.patients : [])]
    .filter((patient) => !deletedIds.includes(patient.id))
  const totalPatients = Math.max(0, (firstPage?.total ?? 0) - deletedIds.length)
  const loading = page.loading
  const handleSearch = useCallback((value: string) => { setSearch(value); setExtraPage({ key: "", patients: [] }); setDeletedIds([]) }, [])

  useEffect(() => {
    setVisibleCount(PAGE_SIZE)
  }, [search, statusFilter])

  const loadMorePatients = useCallback(async () => {
    if (!supabaseEnabled) { setVisibleCount((prev) => prev + PAGE_SIZE); return }
    if (loadingMore || loading || !firstPage || pagedPatients.length >= totalPatients) return
    setLoadingMore(true)
    try {
      const next = await fetchPatientsPageFromSupabase({
        clinicId: clinic.id, from: pagedPatients.length, to: pagedPatients.length + PAGE_SIZE - 1,
        search, status: statusFilter as Patient["status"] | "todos",
      })
      if (latestPage.current !== firstPage) return
      setExtraPage((prev) => ({ key: queryKey, patients: [...(prev.key === queryKey ? prev.patients : []), ...next.patients] }))
    } catch (error) {
      console.error("No se pudo cargar más pacientes", error)
      if (latestPage.current === firstPage) toast.error("No se pudieron cargar más pacientes")
    } finally { setLoadingMore(false) }
  }, [clinic.id, firstPage, loading, loadingMore, pagedPatients.length, queryKey, search, statusFilter, supabaseEnabled, totalPatients])

  let filtered = search ? searchPatients(search) : patients
  if (statusFilter !== "todos") {
    filtered = filtered.filter((p) => p.status === statusFilter)
  }
  const visiblePatients = supabaseEnabled
    ? pagedPatients
    : filtered.slice(0, visibleCount)

  const handleDelete = async () => {
    if (deleteId) {
      await deletePatient(deleteId)
      if (supabaseEnabled) {
        setDeletedIds((prev) => [...prev, deleteId])
      }
      toast.success("Paciente eliminado")
      setDeleteId(null)
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Pacientes"
        description={
          clinic.clinicType === "dental"
            ? `Gestion de pacientes y fichas base de la clínica ${specialty.label.toLowerCase()}.`
            : "Gestion de pacientes de la clinica"
        }
      >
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
        <Select value={statusFilter} onValueChange={(value) => { setStatusFilter(value); setExtraPage({ key: "", patients: [] }); setDeletedIds([]) }}>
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

      {loading || page.error ? (
        <DataLoadState error={page.error} onRetry={page.retry} label="Cargando pacientes..." />
      ) : (
        <PatientTable patients={visiblePatients} onDelete={(id) => setDeleteId(id)} />
      )}

      {((supabaseEnabled && totalPatients > visiblePatients.length) || (!supabaseEnabled && filtered.length > visiblePatients.length)) && (
        <div className="flex justify-center">
          <Button variant="outline" onClick={loadMorePatients} disabled={loadingMore || loading}>
            {loadingMore ? "Cargando..." : "Cargar 10 mas"}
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
