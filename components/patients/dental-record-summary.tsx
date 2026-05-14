"use client"

import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import {
  formatDentalToothRecord,
  getDentalToothStatusDisplayLabel,
  getDentalToothStatusMeta,
  normalizeDentalOdontogram,
  summarizeDentalOdontogram,
} from "@/lib/dental-odontogram"
import { getDentalTreatmentBudgetTotal, normalizeDentalTreatments } from "@/lib/dental-treatments"
import type { Patient } from "@/lib/types"

function renderText(value: string | undefined, fallback = "No registrado") {
  return (value || "").trim() || fallback
}

export function DentalRecordSummary({ patient }: { patient: Patient }) {
  const hygieneLabel = patient.dentalHygieneLevel
    ? patient.dentalHygieneLevel.charAt(0).toUpperCase() + patient.dentalHygieneLevel.slice(1)
    : "Sin evaluar"
  const odontogramRecords = normalizeDentalOdontogram(patient.dentalOdontogram)
  const structuredSummary = summarizeDentalOdontogram(odontogramRecords)
  const treatments = normalizeDentalTreatments(patient.dentalTreatments)
  const treatmentBudget = getDentalTreatmentBudgetTotal(treatments)

  return (
    <div className="grid gap-4 lg:grid-cols-[0.95fr_1.05fr]">
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Ficha odontologica</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Motivo principal</p>
            <p className="text-sm">{renderText(patient.dentalChiefComplaint)}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="secondary">Higiene: {hygieneLabel}</Badge>
            <Badge variant="outline">
              Ultima visita: {patient.dentalLastVisitDate ? patient.dentalLastVisitDate : "No registrada"}
            </Badge>
            <Badge variant="outline">Piezas registradas: {odontogramRecords.length}</Badge>
            <Badge variant="outline">Tratamientos: {treatments.length}</Badge>
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Plan de tratamiento</p>
            <p className="text-sm whitespace-pre-line">{renderText(patient.dentalTreatmentPlan)}</p>
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Presupuesto activo</p>
            <p className="text-sm">{treatments.length > 0 ? `$${treatmentBudget.toLocaleString("es-AR")}` : "Sin tratamientos presupuestados"}</p>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Odontograma resumido</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {odontogramRecords.length === 0 ? (
              <Badge variant="outline">Sin piezas registradas</Badge>
            ) : (
              odontogramRecords.map((record) => {
                const meta = getDentalToothStatusMeta(record.status)
                return (
                  <Badge key={record.tooth} variant="outline" className={meta?.badgeClassName}>
                    {formatDentalToothRecord(record)}: {getDentalToothStatusDisplayLabel(record)}
                  </Badge>
                )
              })
            )}
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Resumen clinico</p>
            <p className="text-sm whitespace-pre-line">{renderText(structuredSummary || patient.dentalOdontogramSummary)}</p>
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Observaciones</p>
            <p className="text-sm whitespace-pre-line">{renderText(patient.dentalObservations)}</p>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
