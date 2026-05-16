"use client"

import { useEffect, useMemo, useState } from "react"
import { ClipboardList, Save, Stethoscope } from "lucide-react"
import { differenceInYears, format, parseISO } from "date-fns"
import { es } from "date-fns/locale"
import { toast } from "sonner"
import { DentalOdontogramField } from "@/components/dental/dental-odontogram-field"
import { EmptyState } from "@/components/shared/empty-state"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import {
  formatDentalToothRecord,
  getDentalToothStatusDisplayLabel,
  getDentalToothStatusMeta,
  normalizeDentalOdontogram,
  summarizeDentalOdontogram,
} from "@/lib/dental-odontogram"
import { normalizeDentalTreatments } from "@/lib/dental-treatments"
import { useClinic } from "@/lib/store"
import type { DentalToothRecord, Patient, Payment } from "@/lib/types"

interface DentalOdontogramEditorProps {
  patient: Patient
}

const DEFAULT_SELECTED_TOOTH = "11"

function formatSafeDate(value: string) {
  try {
    return format(parseISO(value), "d MMM yyyy", { locale: es })
  } catch {
    return value
  }
}

export function DentalOdontogramEditor({ patient }: DentalOdontogramEditorProps) {
  const { updatePatient, getPatientDentalConsultations, getPatientPayments } = useClinic()
  const [records, setRecords] = useState<DentalToothRecord[]>(() => normalizeDentalOdontogram(patient.dentalOdontogram))
  const [selectedTooth, setSelectedTooth] = useState(DEFAULT_SELECTED_TOOTH)
  const [noteDraftsByTooth, setNoteDraftsByTooth] = useState<Record<string, string>>({})
  const patientAge = useMemo(() => {
    try {
      return differenceInYears(new Date(), parseISO(patient.dateOfBirth))
    } catch {
      return 99
    }
  }, [patient.dateOfBirth])
  const supportsChildOdontogram = patientAge < 18
  const [odontogramMode, setOdontogramMode] = useState<"adult" | "child">(patientAge < 12 ? "child" : "adult")

  useEffect(() => {
    setRecords(normalizeDentalOdontogram(patient.dentalOdontogram))
    setNoteDraftsByTooth({})
  }, [patient.dentalOdontogram, patient.id])

  useEffect(() => {
    setOdontogramMode(patientAge < 12 ? "child" : "adult")
  }, [patient.id, patientAge])

  const originalSerialized = useMemo(
    () => JSON.stringify(normalizeDentalOdontogram(patient.dentalOdontogram)),
    [patient.dentalOdontogram],
  )
  const currentSerialized = useMemo(() => JSON.stringify(records), [records])
  const isDirty = originalSerialized !== currentSerialized
  const consultations = getPatientDentalConsultations(patient.id)
  const payments = getPatientPayments(patient.id)
  const treatments = normalizeDentalTreatments(patient.dentalTreatments)
  const currentRecord = useMemo(
    () => normalizeDentalOdontogram(records).find((record) => record.tooth === selectedTooth),
    [records, selectedTooth],
  )
  const toothConsultations = useMemo(
    () =>
      consultations
        .filter((consultation) => consultation.odontogram.some((record) => record.tooth === selectedTooth))
        .sort((a, b) => b.date.localeCompare(a.date)),
    [consultations, selectedTooth],
  )
  const toothTreatments = useMemo(
    () =>
      treatments
        .filter((treatment) => treatment.tooth === selectedTooth)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [selectedTooth, treatments],
  )
  const treatmentPaymentMeta = useMemo(() => {
    const getPaymentTone = (status: "pagado" | "pendiente" | "parcial" | "sin_pago" | "anulado") => {
      if (status === "pagado") return "border-emerald-200 bg-emerald-50 text-emerald-700"
      if (status === "pendiente") return "border-amber-200 bg-amber-50 text-amber-700"
      if (status === "parcial") return "border-sky-200 bg-sky-50 text-sky-700"
      if (status === "anulado") return "border-slate-200 bg-slate-100 text-slate-700"
      return "border-border bg-background text-muted-foreground"
    }

    const buildSummary = (linkedPayments: Payment[]) => {
      if (linkedPayments.length === 0) {
        return {
          label: "Sin pago vinculado",
          badgeClassName: getPaymentTone("sin_pago"),
          paidAmount: 0,
          pendingAmount: 0,
        }
      }

      const paidAmount = linkedPayments
        .filter((payment) => payment.status === "pagado")
        .reduce((sum, payment) => sum + payment.amount, 0)
      const pendingAmount = linkedPayments
        .filter((payment) => payment.status === "pendiente")
        .reduce((sum, payment) => sum + payment.amount, 0)
      const hasPaid = paidAmount > 0
      const hasPending = pendingAmount > 0
      const allVoided = linkedPayments.every((payment) => payment.status === "anulado")

      if (allVoided) {
        return {
          label: "Anulado",
          badgeClassName: getPaymentTone("anulado"),
          paidAmount,
          pendingAmount,
        }
      }

      if (hasPaid && hasPending) {
        return {
          label: "Pago parcial",
          badgeClassName: getPaymentTone("parcial"),
          paidAmount,
          pendingAmount,
        }
      }

      if (hasPending) {
        return {
          label: "Pendiente de pago",
          badgeClassName: getPaymentTone("pendiente"),
          paidAmount,
          pendingAmount,
        }
      }

      return {
        label: "Pagado",
        badgeClassName: getPaymentTone("pagado"),
        paidAmount,
        pendingAmount,
      }
    }

    return new Map(
      toothTreatments.map((treatment) => {
        const linkedPayments = payments.filter((payment) => (payment.dentalTreatmentIds ?? []).includes(treatment.id))
        return [treatment.id, buildSummary(linkedPayments)]
      }),
    )
  }, [payments, toothTreatments])
  const selectedToothDraftNote = noteDraftsByTooth[selectedTooth] ?? ""
  const toothSessionNotes = useMemo(
    () =>
      toothConsultations.map((consultation) => {
        const toothRecord = consultation.odontogram.find((record) => record.tooth === selectedTooth)
        return {
          consultation,
          note:
            toothRecord?.notes?.trim() ||
            consultation.procedures?.trim() ||
            consultation.findings?.trim() ||
            consultation.notes?.trim() ||
            "",
        }
      }).filter((item) => item.note),
    [selectedTooth, toothConsultations],
  )

  const handleSave = () => {
    const normalized = normalizeDentalOdontogram(records).map((record) => {
      const draft = noteDraftsByTooth[record.tooth]?.trim()
      if (!draft) return record

      const timestamp = format(new Date(), "d MMM yyyy", { locale: es })
      const manualNote = `Actualizacion manual ${timestamp}: ${draft}`

      return {
        ...record,
        notes: record.notes?.trim() ? `${record.notes.trim()}\n${manualNote}` : manualNote,
      }
    })

    updatePatient(patient.id, {
      clinicId: patient.clinicId,
      dentalOdontogram: normalized,
      dentalOdontogramSummary: summarizeDentalOdontogram(normalized),
    })
    setNoteDraftsByTooth({})
    toast.success("Odontograma actualizado")
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-4">
          <div className="space-y-2">
            <CardTitle className="text-base">Odontograma actual del paciente</CardTitle>
            {supportsChildOdontogram ? (
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="outline">Paciente menor: {patientAge} años</Badge>
                <div className="inline-flex rounded-lg border bg-background p-1">
                  <button
                    type="button"
                    onClick={() => setOdontogramMode("adult")}
                    className={`rounded-md px-3 py-1 text-xs font-medium transition ${
                      odontogramMode === "adult" ? "bg-primary text-primary-foreground" : "text-muted-foreground"
                    }`}
                  >
                    Permanente
                  </button>
                  <button
                    type="button"
                    onClick={() => setOdontogramMode("child")}
                    className={`rounded-md px-3 py-1 text-xs font-medium transition ${
                      odontogramMode === "child" ? "bg-primary text-primary-foreground" : "text-muted-foreground"
                    }`}
                  >
                    Infantil
                  </button>
                </div>
              </div>
            ) : null}
          </div>
          <Button type="button" onClick={handleSave} disabled={!isDirty}>
            <Save className="mr-2 h-4 w-4" />
            Guardar cambios
          </Button>
        </CardHeader>
        <CardContent>
          <DentalOdontogramField
            records={records}
            onChange={setRecords}
            onSelectedToothChange={setSelectedTooth}
            mode={odontogramMode}
            noteValue={selectedToothDraftNote}
            onNoteChange={(value) =>
              setNoteDraftsByTooth((prev) => ({
                ...prev,
                [selectedTooth]: value,
              }))
            }
            noteLabel="Agregar nota clinica a la pieza"
            notePlaceholder="Escribe una nota nueva para sumar desde esta vista."
            noteDisabled={!currentRecord?.status}
            noteHistoryContent={
              toothSessionNotes.length > 0 ? (
                <div className="rounded-xl border border-dashed p-3">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Notas por sesion</p>
                  <div className="mt-2 space-y-2">
                    {toothSessionNotes.map(({ consultation, note }) => (
                      <div key={`${consultation.id}-note`} className="rounded-lg border bg-background px-3 py-2">
                        <p className="text-xs font-semibold text-foreground">{formatSafeDate(consultation.date)}</p>
                        <p className="mt-1 text-xs text-muted-foreground whitespace-pre-line">{note}</p>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="rounded-xl border border-dashed p-3">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Notas por sesion</p>
                  <p className="mt-1 text-xs text-muted-foreground">Todavia no hay notas historicas registradas para esta pieza.</p>
                </div>
              )
            }
            title="Odontograma"
            description={
              odontogramMode === "child"
                ? "Modo infantil con dentición temporal. Puedes alternar a dentición permanente cuando corresponda."
                : "Modifica el estado actual de las piezas. Este mapa se ve completo desde la ficha del paciente."
            }
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <CardTitle className="text-base">Historial visual por pieza</CardTitle>
            <div className="flex flex-wrap gap-2">
              <Badge variant="secondary">Pieza {selectedTooth}</Badge>
              <Badge variant="outline">Consultas: {toothConsultations.length}</Badge>
              <Badge variant="outline">Tratamientos: {toothTreatments.length}</Badge>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            {currentRecord ? (
              <>
                <Badge variant="outline" className={getDentalToothStatusMeta(currentRecord.status)?.badgeClassName}>
                  Estado actual: {getDentalToothStatusDisplayLabel(currentRecord)}
                </Badge>
                <Badge variant="outline">{formatDentalToothRecord(currentRecord)}</Badge>
              </>
            ) : (
              <Badge variant="outline">Sin estado actual guardado</Badge>
            )}
          </div>

          {currentRecord ? (
            <div className="rounded-xl border bg-muted/20 p-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Estado actual de la pieza</p>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <Badge variant="outline" className={getDentalToothStatusMeta(currentRecord.status)?.badgeClassName}>
                  {formatDentalToothRecord(currentRecord)} · {getDentalToothStatusDisplayLabel(currentRecord)}
                </Badge>
                {currentRecord.notes ? <p className="text-sm text-muted-foreground">{currentRecord.notes}</p> : null}
              </div>
            </div>
          ) : null}

          <div className="grid gap-4 lg:grid-cols-2">
            <div className="space-y-3 rounded-xl border p-4">
              <div className="flex items-center gap-2">
                <ClipboardList className="h-4 w-4 text-muted-foreground" />
                <p className="text-sm font-semibold">Consultas donde se trabajo esta pieza</p>
              </div>
              {toothConsultations.length === 0 ? (
                <EmptyState
                  icon={ClipboardList}
                  title="Sin consultas"
                  description={`Todavia no hay consultas registradas para la pieza ${selectedTooth}.`}
                />
              ) : (
                toothConsultations.map((consultation) => {
                  const toothRecord = consultation.odontogram.find((record) => record.tooth === selectedTooth)
                  return (
                    <div key={consultation.id} className="rounded-xl border bg-background p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-sm font-semibold">{formatSafeDate(consultation.date)}</p>
                        <Badge variant="outline">{consultation.type}</Badge>
                      </div>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {consultation.professionalName || "Sin profesional"}
                      </p>
                      {toothRecord ? (
                        <div className="mt-2 flex flex-wrap items-center gap-2">
                          <Badge variant="outline" className={getDentalToothStatusMeta(toothRecord.status)?.badgeClassName}>
                            {formatDentalToothRecord(toothRecord)} · {getDentalToothStatusDisplayLabel(toothRecord)}
                          </Badge>
                        </div>
                      ) : null}
                      {consultation.chiefComplaint ? (
                        <p className="mt-2 text-sm font-medium text-foreground">{consultation.chiefComplaint}</p>
                      ) : null}
                      {consultation.findings ? <p className="mt-2 text-sm">{consultation.findings}</p> : null}
                      {consultation.procedures ? <p className="mt-1 text-sm text-muted-foreground">{consultation.procedures}</p> : null}
                    </div>
                  )
                })
              )}
            </div>

            <div className="space-y-3 rounded-xl border p-4">
              <div className="flex items-center gap-2">
                <Stethoscope className="h-4 w-4 text-muted-foreground" />
                <p className="text-sm font-semibold">Tratamientos vinculados a esta pieza</p>
              </div>
              {toothTreatments.length === 0 ? (
                <EmptyState
                  icon={Stethoscope}
                  title="Sin tratamientos"
                  description={`No hay tratamientos planificados para la pieza ${selectedTooth}.`}
                />
              ) : (
                toothTreatments.map((treatment) => (
                  <div key={treatment.id} className="rounded-xl border bg-background p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-sm font-semibold">{treatment.planName}</p>
                      <Badge variant="outline">${treatment.amount.toLocaleString("es-AR")}</Badge>
                    </div>
                    <div className="mt-2 flex flex-wrap gap-2">
                      <Badge variant="outline" className={treatmentPaymentMeta.get(treatment.id)?.badgeClassName}>
                        {treatmentPaymentMeta.get(treatment.id)?.label ?? "Sin pago vinculado"}
                      </Badge>
                      <Badge variant="outline">Creado: {formatSafeDate(treatment.createdAt)}</Badge>
                      {typeof treatmentPaymentMeta.get(treatment.id)?.paidAmount === "number" &&
                      (treatmentPaymentMeta.get(treatment.id)?.paidAmount ?? 0) > 0 ? (
                        <Badge variant="outline">Cobrado: ${treatmentPaymentMeta.get(treatment.id)?.paidAmount.toLocaleString("es-AR")}</Badge>
                      ) : null}
                      {typeof treatmentPaymentMeta.get(treatment.id)?.pendingAmount === "number" &&
                      (treatmentPaymentMeta.get(treatment.id)?.pendingAmount ?? 0) > 0 ? (
                        <Badge variant="outline">Pendiente: ${treatmentPaymentMeta.get(treatment.id)?.pendingAmount.toLocaleString("es-AR")}</Badge>
                      ) : null}
                    </div>
                    {treatment.notes ? <p className="mt-2 text-sm text-muted-foreground">{treatment.notes}</p> : null}
                  </div>
                ))
              )}
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
