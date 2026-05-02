"use client"

import { useState, useCallback, useEffect } from "react"
import { Plus } from "lucide-react"
import { Button } from "@/components/ui/button"
import { PageHeader } from "@/components/shared/page-header"
import { SearchInput } from "@/components/shared/search-input"
import { SessionList } from "@/components/sessions/session-list"
import { SessionForm } from "@/components/sessions/session-form"
import { SessionEditDialog } from "@/components/sessions/session-edit-dialog"
import { ConfirmDialog } from "@/components/shared/confirm-dialog"
import { SpecialtyLockedState } from "@/components/shared/specialty-locked-state"
import { useClinic } from "@/lib/store"
import type { Attachment, Session, SessionMeasurement } from "@/lib/types"
import { getClinicSpecialtyConfig } from "@/lib/clinic-specialties"
import { toast } from "sonner"

export default function SesionesPage() {
  const PAGE_SIZE = 10
  const { clinic, sessions, patients, addSession, updateSession, deleteSession, assignSessionToPackage } = useClinic()
  const [formOpen, setFormOpen] = useState(false)
  const [search, setSearch] = useState("")
  const [deleteId, setDeleteId] = useState<string | null>(null)
  const [editingSession, setEditingSession] = useState<Session | null>(null)
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE)

  const handleSearch = useCallback((value: string) => {
    setSearch(value)
  }, [])

  const filtered = search
    ? sessions.filter((s) => {
        const patient = patients.find((p) => p.id === s.patientId)
        const name = patient ? `${patient.firstName} ${patient.lastName}` : ""
        return (
          name.toLowerCase().includes(search.toLowerCase()) ||
          s.type.toLowerCase().includes(search.toLowerCase()) ||
          s.notes.toLowerCase().includes(search.toLowerCase())
        )
      })
    : sessions

  const sortedSessions = [...filtered].sort((a, b) => b.date.localeCompare(a.date))
  const visibleSessions = sortedSessions.slice(0, visibleCount)

  useEffect(() => {
    setVisibleCount(PAGE_SIZE)
  }, [search])

  if (clinic.clinicType !== "physio") {
    const specialty = getClinicSpecialtyConfig(clinic.clinicType)
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title="Sesiones" description={`Modulo clínico exclusivo de fisioterapia por ahora.`} />
        <SpecialtyLockedState
          title={`Sesiones todavía no está disponible para ${specialty.label.toLowerCase()}`}
          description="El enchufe multiespecialidad ya está activo, pero este módulo sigue reservado para la experiencia de fisioterapia mientras armamos los flujos clínicos específicos."
        />
      </div>
    )
  }

  const handleSubmit = async (data: {
    branchId: string
    patientId: string
    professionalName: string
    exerciseCategoryId?: string
    exerciseSubcategoryId?: string
    date: string
    duration: number
    type: string
    objectives: string
    techniques: string
    evolution: string
    notes: string
    templateUsed?: string
    attachments: Attachment[]
    measurements: SessionMeasurement[]
    packagePaymentId?: string
  }) => {
    const { packagePaymentId, ...sessionData } = data
    const createdSession = await addSession(sessionData)
    if (packagePaymentId) {
      assignSessionToPackage(createdSession.id, packagePaymentId)
    }
    toast.success("Sesion registrada correctamente")
  }

  const handleSaveSession = (sessionId: string, data: Partial<Session>, packagePaymentId?: string) => {
    updateSession(sessionId, data)
    assignSessionToPackage(sessionId, packagePaymentId)
    toast.success("Sesion actualizada correctamente")
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Sesiones" description="Registro de sesiones clinicas">
        <Button onClick={() => setFormOpen(true)}>
          <Plus className="mr-2 h-4 w-4" />
          Nueva sesion
        </Button>
      </PageHeader>

      <SearchInput
        placeholder="Buscar por paciente, tipo o notas..."
        onSearch={handleSearch}
        className="max-w-sm"
      />

      <SessionList
        sessions={visibleSessions}
        onOpen={setEditingSession}
        onDelete={(id) => setDeleteId(id)}
      />

      {sortedSessions.length > visibleSessions.length && (
        <div className="flex justify-center">
          <Button variant="outline" onClick={() => setVisibleCount((prev) => prev + PAGE_SIZE)}>
            Cargar 10 mas
          </Button>
        </div>
      )}

      <SessionForm
        open={formOpen}
        onOpenChange={setFormOpen}
        onSubmit={handleSubmit}
      />

      <SessionEditDialog
        key={editingSession?.id ?? "sessions-page-edit"}
        open={!!editingSession}
        session={editingSession}
        onOpenChange={(open) => !open && setEditingSession(null)}
        onSave={handleSaveSession}
      />

      <ConfirmDialog
        open={!!deleteId}
        onOpenChange={(open) => !open && setDeleteId(null)}
        title="Eliminar sesion"
        description="Esta accion no se puede deshacer. Se eliminara el registro de la sesion."
        confirmLabel="Eliminar"
        onConfirm={() => {
          if (deleteId) {
            deleteSession(deleteId)
            toast.success("Sesion eliminada")
            setDeleteId(null)
          }
        }}
        variant="destructive"
      />
    </div>
  )
}
