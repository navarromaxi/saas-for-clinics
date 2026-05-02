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
import { isSupabaseConfigured } from "@/lib/supabase/client"
import { getCurrentClinicContext } from "@/lib/supabase/context"
import { fetchPatientsPageFromSupabase } from "@/lib/supabase/patients"
import type { Patient } from "@/lib/types"
import { toast } from "sonner"
import { getClinicSpecialtyConfig } from "@/lib/clinic-specialties"

export default function PacientesPage() {
  const PAGE_SIZE = 10
  const supabaseEnabled = isSupabaseConfigured()
  const { clinic, authReady, isAuthenticated, searchPatients, patients, deletePatient } = useClinic()
  const specialty = getClinicSpecialtyConfig(clinic.clinicType)
  const [search, setSearch] = useState("")
  const [statusFilter, setStatusFilter] = useState("todos")
  const [deleteId, setDeleteId] = useState<string | null>(null)
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE)
  const [pagedPatients, setPagedPatients] = useState<Patient[]>([])
  const [totalPatients, setTotalPatients] = useState(0)
  const [loading, setLoading] = useState(false)
  const [loadingMore, setLoadingMore] = useState(false)

  const handleSearch = useCallback((value: string) => {
    setSearch(value)
  }, [])

  useEffect(() => {
    if (!supabaseEnabled) return
    if (!authReady || !isAuthenticated) return

    let cancelled = false

    const loadPatients = async () => {
      setLoading(true)
      try {
        const clinicContext = await getCurrentClinicContext()
        if (cancelled) return

        const { patients: remotePatients, total } = await fetchPatientsPageFromSupabase({
          clinicId: clinicContext.clinicId,
          from: 0,
          to: PAGE_SIZE - 1,
          search,
          status: statusFilter as Patient["status"] | "todos",
        })

        if (cancelled) return
        setPagedPatients(remotePatients)
        setTotalPatients(total)
      } catch (error) {
        if (!cancelled) {
          console.error("No se pudo cargar pagina de pacientes", error)
          toast.error("No se pudieron cargar los pacientes")
        }
      } finally {
        if (!cancelled) {
          setLoading(false)
          setLoadingMore(false)
        }
      }
    }

    void loadPatients()

    return () => {
      cancelled = true
    }
  }, [PAGE_SIZE, authReady, isAuthenticated, search, statusFilter, supabaseEnabled])

  useEffect(() => {
    setVisibleCount(PAGE_SIZE)
  }, [search, statusFilter])

  const loadMorePatients = useCallback(async () => {
    if (!supabaseEnabled) {
      setVisibleCount((prev) => prev + PAGE_SIZE)
      return
    }
    if (loadingMore || loading || pagedPatients.length >= totalPatients) return

    setLoadingMore(true)
    try {
      const clinicContext = await getCurrentClinicContext()
      const { patients: nextPatients, total } = await fetchPatientsPageFromSupabase({
        clinicId: clinicContext.clinicId,
        from: pagedPatients.length,
        to: pagedPatients.length + PAGE_SIZE - 1,
        search,
        status: statusFilter as Patient["status"] | "todos",
      })

      setPagedPatients((prev) => [...prev, ...nextPatients])
      setTotalPatients(total)
    } catch (error) {
      console.error("No se pudo cargar mas pacientes", error)
      toast.error("No se pudieron cargar mas pacientes")
    } finally {
      setLoadingMore(false)
    }
  }, [PAGE_SIZE, loading, loadingMore, pagedPatients.length, search, statusFilter, supabaseEnabled, totalPatients])

  let filtered = search ? searchPatients(search) : patients
  if (statusFilter !== "todos") {
    filtered = filtered.filter((p) => p.status === statusFilter)
  }
  const visiblePatients = supabaseEnabled
    ? pagedPatients
    : filtered.slice(0, visibleCount)

  const handleDelete = () => {
    if (deleteId) {
      deletePatient(deleteId)
      if (supabaseEnabled) {
        setPagedPatients((prev) => prev.filter((patient) => patient.id !== deleteId))
        setTotalPatients((prev) => Math.max(0, prev - 1))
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

      {loading && visiblePatients.length === 0 ? (
        <p className="text-center text-sm text-muted-foreground">Cargando pacientes...</p>
      ) : (
        <PatientTable patients={visiblePatients} onDelete={(id) => setDeleteId(id)} />
      )}

      {((supabaseEnabled && totalPatients > visiblePatients.length) || (!supabaseEnabled && filtered.length > visiblePatients.length)) && (
        <div className="flex justify-center">
          <Button variant="outline" onClick={loadMorePatients} disabled={loadingMore}>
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
