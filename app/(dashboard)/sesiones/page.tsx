"use client"

import { useResettableState } from "@/hooks/use-resettable-state"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { useSearchParams } from "next/navigation"
import { Plus } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/shared/async-button"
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
import { createResumableMutation, type MutationStep } from "@/lib/retryable-mutation"
import type {
  Attachment,
  DentalConsultation,
  DentalConsultationPaymentSummary,
  DentalConsultationTreatment,
  DentalTreatmentRecord,
  Payment,
  Session,
  SessionMeasurement,
} from "@/lib/types"

function mapConsultationPaymentMethod(paymentMethod?: DentalConsultationFormData["paymentMethod"]) {
  if (paymentMethod === "tarjeta_debito") {
    return { method: "tarjeta" as const, cardType: "debito" as const }
  }

  if (paymentMethod === "tarjeta_credito") {
    return { method: "tarjeta" as const, cardType: "credito" as const }
  }

  return {
    method: (paymentMethod ?? "efectivo") as Payment["method"],
    cardType: undefined,
  }
}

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
    updatePayment,
    deletePayment,
    addSupplyMovement,
    payments,
  } = useClinic()
  const [formOpen, setFormOpen] = useState(false)
  const [search, setSearch] = useState("")
  const [deleteId, setDeleteId] = useState<string | null>(null)
  const [editingSession, setEditingSession] = useState<Session | null>(null)
  const [editingConsultation, setEditingConsultation] = useState<DentalConsultation | null>(null)
  const submission = useRef(createResumableMutation())
  const editSubmission = useRef(createResumableMutation())
  const deleteSubmission = useRef(createResumableMutation())
  const [visibleCount, setVisibleCount] = useResettableState(JSON.stringify([search]), PAGE_SIZE)


  const handleSearch = useCallback((value: string) => {
    setSearch(value)
  }, [])

  useEffect(() => {
    if (preselectedPatientId) {
      setFormOpen(true)
    }
  }, [preselectedPatientId])

  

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

    const savePatientDentalState = async (
      patientId: string,
      consultationDate: string,
      chiefComplaint: string,
      findings: string,
      recommendations: string,
      odontogram: DentalConsultation["odontogram"],
    ) => {
      const normalizedOdontogram = normalizeDentalOdontogram(odontogram)
      await updatePatient(patientId, {
        clinicId: clinic.id,
        dentalLastVisitDate: consultationDate,
        dentalChiefComplaint: chiefComplaint || undefined,
        dentalTreatmentPlan: recommendations || undefined,
        dentalObservations: findings || undefined,
        dentalOdontogram: normalizedOdontogram,
        dentalOdontogramSummary: summarizeDentalOdontogram(normalizedOdontogram),
      })
    }

    const syncConsultationTreatment = async (
      consultation: Pick<DentalConsultation, "id" | "patientId" | "branchId" | "date" | "treatment" | "paymentSummary">,
      treatment: DentalConsultationFormData["treatment"],
      chargedAmount = 0,
      paymentMethod?: DentalConsultationFormData["paymentMethod"],
      step: MutationStep = async (_key, action) => action(),
    ): Promise<{
      treatment?: DentalConsultationTreatment
      paymentSummary?: DentalConsultationPaymentSummary
    }> => {
      const patient = patients.find((item) => item.id === consultation.patientId)
      if (!patient) return {}

      const existingTreatments = normalizeDentalTreatments(patient.dentalTreatments)
      const existingTreatmentId = consultation.treatment?.linkedTreatmentId
      const existingPaidPayment = consultation.paymentSummary?.paidPaymentId
        ? payments.find((payment) => payment.id === consultation.paymentSummary?.paidPaymentId)
        : undefined
      const existingPendingPayment = consultation.paymentSummary?.pendingPaymentId
        ? payments.find((payment) => payment.id === consultation.paymentSummary?.pendingPaymentId)
        : undefined

      if (!treatment) {
        if (existingTreatmentId) {
          await step("treatment-step-0", () => updatePatient(consultation.patientId, {
            clinicId: clinic.id,
            dentalTreatments: existingTreatments.filter((item) => item.id !== existingTreatmentId),
          }))
        }

        if (consultation.paymentSummary?.paidPaymentId) {
          const paidPaymentId = consultation.paymentSummary.paidPaymentId
          await step("treatment-step-1", () => deletePayment(paidPaymentId))
        }

        if (consultation.paymentSummary?.pendingPaymentId) {
          const pendingPaymentId = consultation.paymentSummary.pendingPaymentId
          await step("treatment-step-2", () => deletePayment(pendingPaymentId))
        }

        return {}
      }

      const treatmentId = await step("treatment-id", async () => existingTreatmentId ?? crypto.randomUUID())
      const normalizedChargedAmount = Math.max(0, Math.min(chargedAmount, treatment.amount))
      const pendingAmount = Math.max(treatment.amount - normalizedChargedAmount, 0)
      const treatmentStatus: DentalConsultationTreatment["status"] =
        treatment.status === "cancelado" ? "cancelado" : "presupuestado"

      const persistedTreatment = {
        linkedTreatmentId: treatmentId,
        planId: treatment.planId,
        planName: treatment.planName,
        tooth: treatment.tooth,
        amount: treatment.amount,
        notes: treatment.notes,
        status: treatmentStatus,
      } satisfies DentalConsultationTreatment

      const treatmentRecord: DentalTreatmentRecord = {
        id: treatmentId,
        planId: treatment.planId,
        planName: treatment.planName,
        tooth: treatment.tooth,
        amount: treatment.amount,
        notes: treatment.notes,
        status: treatmentStatus,
        createdAt:
          existingTreatments.find((item) => item.id === treatmentId)?.createdAt ??
          new Date().toISOString().slice(0, 10),
      }

      await step("treatment-step-3", () => updatePatient(consultation.patientId, {
        clinicId: clinic.id,
        dentalTreatments: [
          treatmentRecord,
          ...existingTreatments.filter((item) => item.id !== treatmentId),
        ],
      }))

      if (!consultation.branchId) {
        return {
          treatment: persistedTreatment,
          paymentSummary: {
            chargedAmount: normalizedChargedAmount,
            pendingAmount,
            paidPaymentId: existingPaidPayment?.id,
            pendingPaymentId: existingPendingPayment?.id,
          },
        }
      }

      const patientName = `${patient.firstName} ${patient.lastName}`.trim()
      const description = buildDentalPaymentDescription([treatmentRecord], patientName)
      const upsertLinkedPayment = async (
        existingPayment: Payment | undefined,
        amount: number,
        status: Payment["status"],
      ) => {
        const paymentConfig = mapConsultationPaymentMethod(paymentMethod)
        if (existingPayment) {
          await updatePayment(existingPayment.id, {
            patientId: consultation.patientId,
            branchId: consultation.branchId,
            paymentKind: "individual",
            amount,
            method: paymentConfig.method,
            cardType: paymentConfig.cardType,
            status,
            date: consultation.date,
            description,
            dentalTreatmentIds: [treatmentId],
          })
          return existingPayment.id
        }

        return (await addPayment({
          patientId: consultation.patientId,
          branchId: consultation.branchId,
          paymentKind: "individual",
          amount,
          method: paymentConfig.method,
          cardType: paymentConfig.cardType,
          status,
          date: consultation.date,
          description,
          dentalTreatmentIds: [treatmentId],
          attachments: [],
        })).id
      }

      let paidPaymentId = existingPaidPayment?.id
      let pendingPaymentId = existingPendingPayment?.id

      if (normalizedChargedAmount > 0) {
        paidPaymentId = await step("treatment-step-4", () => upsertLinkedPayment(existingPaidPayment, normalizedChargedAmount, "pagado"))
      } else if (existingPaidPayment) {
        await step("treatment-step-5", () => deletePayment(existingPaidPayment.id))
        paidPaymentId = undefined
      }

      if (pendingAmount > 0) {
        pendingPaymentId = await step("treatment-step-6", () => upsertLinkedPayment(existingPendingPayment, pendingAmount, "pendiente"))
      } else if (existingPendingPayment) {
        await step("treatment-step-7", () => deletePayment(existingPendingPayment.id))
        pendingPaymentId = undefined
      }

      return {
        treatment: persistedTreatment,
        paymentSummary: {
          chargedAmount: normalizedChargedAmount,
          pendingAmount,
          paidPaymentId,
          pendingPaymentId,
        },
      }
    }

    const registerSupplyConsumption = async (
      patientId: string,
      branchId: string | undefined,
      consultationDate: string,
      suppliesUsed: DentalConsultationFormData["suppliesUsed"],
      step: MutationStep,
    ) => {
      if (!suppliesUsed?.length) return

      const patient = patients.find((item) => item.id === patientId)
      const patientName = patient ? `${patient.firstName} ${patient.lastName}`.trim() : "Paciente"
      const nextStockBySupply = new Map(supplies.map((supply) => [supply.id, supply.currentStock]))

      for (const [index, item] of suppliesUsed.entries()) {
        const movement = await step(`supply-${index}`, async () => {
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

          return addSupplyMovement({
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
        })
        nextStockBySupply.set(item.supplyId, movement.newStock)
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
      const { treatment, chargeNow, chargedAmount, suppliesUsed, paymentMethod, ...consultationData } = data
      await submission.current.run(data, async (step) => {
        await step("validate-supplies", async () => validateSupplyConsumption(suppliesUsed))
        const created = await step("consultation", () => addDentalConsultation({
          ...consultationData,
          treatment,
          suppliesUsed,
        }))
        await registerSupplyConsumption(created.patientId, created.branchId, created.date, suppliesUsed, step)
        const linkedData = await syncConsultationTreatment(created, treatment, chargedAmount ?? 0, paymentMethod, step)
        if (linkedData.treatment || linkedData.paymentSummary) {
          await updateDentalConsultation(created.id, linkedData)
        }
        await savePatientDentalState(
          created.patientId,
          created.date,
          created.chiefComplaint,
          created.findings,
          created.recommendations,
          created.odontogram,
        )
      })
      toast.success(chargeNow ? "Consulta, tratamiento y cobro registrados" : treatment ? "Consulta, tratamiento y cobro pendiente registrados" : "Consulta odontológica registrada")
    }

    const handleDentalSave = async (data: DentalConsultationFormData) => {
      if (!editingConsultation) return
      const { treatment, chargeNow, chargedAmount, suppliesUsed, paymentMethod, ...consultationData } = data
      await editSubmission.current.run({ id: editingConsultation.id, data }, async (step) => {
        const linkedData = await syncConsultationTreatment(editingConsultation, treatment, chargedAmount ?? 0, paymentMethod, step)
        await updateDentalConsultation(editingConsultation.id, {
          ...consultationData,
          treatment: linkedData.treatment,
          paymentSummary: linkedData.paymentSummary,
          suppliesUsed,
        })
        await savePatientDentalState(
          consultationData.patientId,
          consultationData.date,
          consultationData.chiefComplaint,
          consultationData.findings,
          consultationData.recommendations,
          consultationData.odontogram,
        )
      })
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
          onConfirm={async () => {
            if (deleteId) {
              const consultationToDelete = dentalConsultations.find((item) => item.id === deleteId)
              await deleteSubmission.current.run(deleteId, async (step) => {
                  if (consultationToDelete) {
                    await syncConsultationTreatment(consultationToDelete, undefined, 0, undefined, step)
                  }
                  await deleteDentalConsultation(deleteId)
              })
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
    await submission.current.run(data, async (step) => {
      const createdSession = await step("session", () => addSession(sessionData))
      if (packagePaymentId) {
        await assignSessionToPackage(createdSession.id, packagePaymentId)
      }
    })
    toast.success("Sesion registrada correctamente")
  }

  const handleSaveSession = async (sessionId: string, data: Partial<Session>, packagePaymentId?: string) => {
    await updateSession(sessionId, data)
    await assignSessionToPackage(sessionId, packagePaymentId)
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
        onConfirm={async () => {
          if (deleteId) {
            await deleteSession(deleteId)
            toast.success("Sesion eliminada")
            setDeleteId(null)
          }
        }}
        variant="destructive"
      />
    </div>
  )
}
