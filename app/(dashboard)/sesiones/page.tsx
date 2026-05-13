"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import { useSearchParams } from "next/navigation"
import { Plus } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { PageHeader } from "@/components/shared/page-header"
import { SearchInput } from "@/components/shared/search-input"
import { SessionList } from "@/components/sessions/session-list"
import { SessionForm } from "@/components/sessions/session-form"
import { SessionEditDialog } from "@/components/sessions/session-edit-dialog"
import { ConfirmDialog } from "@/components/shared/confirm-dialog"
import { SpecialtyLockedState } from "@/components/shared/specialty-locked-state"
import { DentalConsultationList } from "@/components/dental/dental-consultation-list"
import { DentalConsultationForm, type DentalConsultationFormData } from "@/components/dental/dental-consultation-form"
import { normalizeDentalOdontogram, summarizeDentalOdontogram } from "@/lib/dental-odontogram"
import { buildDentalPaymentDescription } from "@/lib/dental-treatment-payments"
import { normalizeDentalTreatments } from "@/lib/dental-treatments"
import { getClinicSpecialtyConfig } from "@/lib/clinic-specialties"
import { useClinic } from "@/lib/store"
import type { Attachment, DentalConsultation, Session, SessionMeasurement } from "@/lib/types"

export default function SesionesPage() {
  const PAGE_SIZE = 10
  const searchParams = useSearchParams()
  const preselectedPatientId = searchParams.get("patientId") ?? undefined
  const {
    clinic,
    sessions,
    patients,
    supplies,
    addSession,
    updateSession,
    deleteSession,
    assignSessionToPackage,
    dentalConsultations,
    addDentalConsultation,
    updateDentalConsultation,
    deleteDentalConsultation,
    updatePatient,
    addPayment,
    addSupplyMovement,
  } = useClinic()
  const [formOpen, setFormOpen] = useState(false)
  const [search, setSearch] = useState("")
  const [deleteId, setDeleteId] = useState<string | null>(null)
  const [editingSession, setEditingSession] = useState<Session | null>(null)
  const [editingConsultation, setEditingConsultation] = useState<DentalConsultation | null>(null)
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE)

  const handleSearch = useCallback((value: string) => {
    setSearch(value)
  }, [])

  useEffect(() => {
    if (preselectedPatientId) {
      setFormOpen(true)
    }
  }, [preselectedPatientId])

  useEffect(() => {
    setVisibleCount(PAGE_SIZE)
  }, [search])

  if (clinic.clinicType === "dental") {
    const filteredDentalConsultations = search
      ? dentalConsultations.filter((consultation) => {
          const patient = patients.find((item) => item.id === consultation.patientId)
          const name = patient ? `${patient.firstName} ${patient.lastName}` : ""
          const query = search.toLowerCase()
          return (
            name.toLowerCase().includes(query) ||
            consultation.type.toLowerCase().includes(query) ||
            consultation.chiefComplaint.toLowerCase().includes(query) ||
            consultation.notes.toLowerCase().includes(query)
          )
        })
      : dentalConsultations

    const sortedConsultations = [...filteredDentalConsultations].sort((a, b) => b.date.localeCompare(a.date))
    const visibleConsultations = sortedConsultations.slice(0, visibleCount)

    const savePatientDentalState = (
      patientId: string,
      consultationDate: string,
      chiefComplaint: string,
      findings: string,
      recommendations: string,
      odontogram: DentalConsultation["odontogram"],
    ) => {
      const normalizedOdontogram = normalizeDentalOdontogram(odontogram)
      updatePatient(patientId, {
        clinicId: clinic.id,
        dentalLastVisitDate: consultationDate,
        dentalChiefComplaint: chiefComplaint || undefined,
        dentalTreatmentPlan: recommendations || undefined,
        dentalObservations: findings || undefined,
        dentalOdontogram: normalizedOdontogram,
        dentalOdontogramSummary: summarizeDentalOdontogram(normalizedOdontogram),
      })
    }

    const syncConsultationTreatment = (
      patientId: string,
      branchId: string | undefined,
      treatment: {
        planId?: string
        planName: string
        tooth?: string
        amount: number
        notes?: string
        status: "aceptado" | "realizado"
      } | undefined,
      chargeNow: boolean,
    ) => {
      if (!treatment) return

      const patient = patients.find((item) => item.id === patientId)
      if (!patient) return

      const nextTreatment = {
        id: `dt-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        planId: treatment.planId,
        planName: treatment.planName,
        tooth: treatment.tooth,
        status: treatment.status,
        amount: treatment.amount,
        notes: treatment.notes,
        createdAt: new Date().toISOString().slice(0, 10),
      }

      const existingTreatments = normalizeDentalTreatments(patient.dentalTreatments)
      updatePatient(patientId, {
        clinicId: clinic.id,
        dentalTreatments: [nextTreatment, ...existingTreatments],
      })

      if (branchId) {
        const patientName = `${patient.firstName} ${patient.lastName}`.trim()
        addPayment({
          patientId,
          branchId,
          paymentKind: "individual",
          amount: nextTreatment.amount,
          method: "efectivo",
          status: chargeNow ? "pagado" : "pendiente",
          date: new Date().toISOString().slice(0, 10),
          description: buildDentalPaymentDescription([nextTreatment], patientName),
          dentalTreatmentIds: [nextTreatment.id],
          attachments: [],
        })
      }
    }

    const registerSupplyConsumption = async (
      patientId: string,
      branchId: string | undefined,
      consultationDate: string,
      suppliesUsed: DentalConsultationFormData["suppliesUsed"],
    ) => {
      if (!suppliesUsed?.length) return

      const patient = patients.find((item) => item.id === patientId)
      const patientName = patient ? `${patient.firstName} ${patient.lastName}`.trim() : "Paciente"
      const nextStockBySupply = new Map(supplies.map((supply) => [supply.id, supply.currentStock]))

      for (const item of suppliesUsed) {
        const selectedSupply = supplies.find((supply) => supply.id === item.supplyId)
        if (!selectedSupply) {
          throw new Error(`No se encontro el insumo ${item.supplyName}`)
        }

        const previousStock = nextStockBySupply.get(selectedSupply.id) ?? selectedSupply.currentStock
        if (item.quantity > previousStock) {
          throw new Error(`No hay stock suficiente para ${selectedSupply.name}`)
        }

        const newStock = previousStock - item.quantity
        nextStockBySupply.set(selectedSupply.id, newStock)

        await addSupplyMovement({
          supplyId: selectedSupply.id,
          branchId: branchId ?? selectedSupply.branchId,
          type: "egreso",
          quantity: item.quantity,
          previousStock,
          newStock,
          unitCost: selectedSupply.unitCost,
          notes: item.notes || `Consumo en consulta ${consultationDate} - ${patientName}`,
          date: consultationDate,
        })
      }
    }

    const validateSupplyConsumption = (suppliesUsed: DentalConsultationFormData["suppliesUsed"]) => {
      if (!suppliesUsed?.length) return

      const nextStockBySupply = new Map(supplies.map((supply) => [supply.id, supply.currentStock]))

      for (const item of suppliesUsed) {
        const selectedSupply = supplies.find((supply) => supply.id === item.supplyId)
        if (!selectedSupply) {
          throw new Error(`No se encontro el insumo ${item.supplyName}`)
        }

        const previousStock = nextStockBySupply.get(selectedSupply.id) ?? selectedSupply.currentStock
        if (item.quantity > previousStock) {
          throw new Error(`No hay stock suficiente para ${selectedSupply.name}`)
        }

        nextStockBySupply.set(selectedSupply.id, previousStock - item.quantity)
      }
    }

    const handleDentalSubmit = async (data: DentalConsultationFormData) => {
      const { treatment, chargeNow, suppliesUsed, ...consultationData } = data
      validateSupplyConsumption(suppliesUsed)
      const created = await addDentalConsultation(consultationData)
      await registerSupplyConsumption(created.patientId, created.branchId, created.date, suppliesUsed)
      savePatientDentalState(
        created.patientId,
        created.date,
        created.chiefComplaint,
        created.findings,
        created.recommendations,
        created.odontogram,
      )
      syncConsultationTreatment(created.patientId, created.branchId, treatment, chargeNow)
      toast.success(chargeNow ? "Consulta, tratamiento y cobro registrados" : treatment ? "Consulta, tratamiento y cobro pendiente registrados" : "Consulta odontológica registrada")
    }

    const handleDentalSave = async (data: DentalConsultationFormData) => {
      if (!editingConsultation) return
      const { treatment, chargeNow, suppliesUsed, ...consultationData } = data
      updateDentalConsultation(editingConsultation.id, { ...consultationData, suppliesUsed })
      savePatientDentalState(
        consultationData.patientId,
        consultationData.date,
        consultationData.chiefComplaint,
        consultationData.findings,
        consultationData.recommendations,
        consultationData.odontogram,
      )
      syncConsultationTreatment(consultationData.patientId, consultationData.branchId, treatment, chargeNow)
      setEditingConsultation(null)
      toast.success(chargeNow ? "Consulta actualizada y cobro registrado" : treatment ? "Consulta actualizada, tratamiento y cobro pendiente agregados" : "Consulta odontológica actualizada")
    }

    return (
      <div className="flex flex-col gap-6">
        <PageHeader title="Consultas" description="Registro clínico odontológico y actualización del odontograma del paciente.">
          <Button onClick={() => setFormOpen(true)}>
            <Plus className="mr-2 h-4 w-4" />
            Nueva consulta
          </Button>
        </PageHeader>

        <SearchInput
          placeholder="Buscar por paciente, tipo, motivo o notas..."
          onSearch={handleSearch}
          className="max-w-sm"
        />

        <DentalConsultationList
          consultations={visibleConsultations}
          onOpen={setEditingConsultation}
          onDelete={(id) => setDeleteId(id)}
        />

        {sortedConsultations.length > visibleConsultations.length && (
          <div className="flex justify-center">
            <Button variant="outline" onClick={() => setVisibleCount((prev) => prev + PAGE_SIZE)}>
              Cargar 10 más
            </Button>
          </div>
        )}

        <DentalConsultationForm
          open={formOpen}
          onOpenChange={setFormOpen}
          initialPatientId={preselectedPatientId}
          onSubmit={handleDentalSubmit}
        />

        <DentalConsultationForm
          open={!!editingConsultation}
          onOpenChange={(open) => !open && setEditingConsultation(null)}
          consultationToEdit={editingConsultation}
          onSubmit={handleDentalSave}
        />

        <ConfirmDialog
          open={!!deleteId}
          onOpenChange={(open) => !open && setDeleteId(null)}
          title="Eliminar consulta"
          description="Esta acción no se puede deshacer. Se eliminará el registro clínico de la consulta."
          confirmLabel="Eliminar"
          onConfirm={() => {
            if (deleteId) {
              deleteDentalConsultation(deleteId)
              toast.success("Consulta eliminada")
              setDeleteId(null)
            }
          }}
          variant="destructive"
        />
      </div>
    )
  }

  if (clinic.clinicType !== "physio") {
    const specialty = getClinicSpecialtyConfig(clinic.clinicType)
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title="Sesiones" description="Modulo clínico exclusivo de fisioterapia por ahora." />
        <SpecialtyLockedState
          title={`Sesiones todavía no está disponible para ${specialty.label.toLowerCase()}`}
          description="El enchufe multiespecialidad ya está activo, pero este módulo sigue reservado para la experiencia de fisioterapia mientras armamos los flujos clínicos específicos."
        />
      </div>
    )
  }

  const filtered = search
    ? sessions.filter((session) => {
        const patient = patients.find((item) => item.id === session.patientId)
        const name = patient ? `${patient.firstName} ${patient.lastName}` : ""
        return (
          name.toLowerCase().includes(search.toLowerCase()) ||
          session.type.toLowerCase().includes(search.toLowerCase()) ||
          session.notes.toLowerCase().includes(search.toLowerCase())
        )
      })
    : sessions

  const sortedSessions = [...filtered].sort((a, b) => b.date.localeCompare(a.date))
  const visibleSessions = sortedSessions.slice(0, visibleCount)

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
