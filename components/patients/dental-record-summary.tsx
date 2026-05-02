"use client"

import type { Patient } from "@/lib/types"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"

function renderText(value: string | undefined, fallback = "No registrado") {
  return (value || "").trim() || fallback
}

export function DentalRecordSummary({ patient }: { patient: Patient }) {
  const hygieneLabel = patient.dentalHygieneLevel
    ? patient.dentalHygieneLevel.charAt(0).toUpperCase() + patient.dentalHygieneLevel.slice(1)
    : "Sin evaluar"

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
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Plan de tratamiento</p>
            <p className="text-sm whitespace-pre-line">{renderText(patient.dentalTreatmentPlan)}</p>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Odontograma resumido</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Resumen clínico</p>
            <p className="text-sm whitespace-pre-line">{renderText(patient.dentalOdontogramSummary)}</p>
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
