"use client"

import { FileText, Paperclip, Clock } from "lucide-react"
import { Card, CardContent } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { EmptyState } from "@/components/shared/empty-state"
import { useClinic } from "@/lib/store"
import { format, isValid, parseISO } from "date-fns"
import { es } from "date-fns/locale"
import { formatMeasurementLabel, getMeasurementComparisonsBySession } from "@/lib/session-measurements"
import { getSessionCategory, getSessionSubcategory } from "@/lib/session-taxonomy"

interface ClinicalHistoryProps {
  patientId: string
}

export function ClinicalHistory({ patientId }: ClinicalHistoryProps) {
  const { getPatientSessions, exerciseCategories, exerciseSubcategories } = useClinic()
  const sessions = getPatientSessions(patientId)
  const measurementComparisons = getMeasurementComparisonsBySession(sessions)

  const formatSessionDate = (value: string) => {
    const parsedDate = parseISO(value)
    if (!isValid(parsedDate)) return "Fecha invalida"
    return format(parsedDate, "d 'de' MMMM, yyyy", { locale: es })
  }

  const getSessionMeasurements = (session: (typeof sessions)[number]) => {
    const comparedMeasurements = measurementComparisons.get(session.id) ?? []
    if (comparedMeasurements.length > 0) return comparedMeasurements

    return (session.measurements ?? []).map((measurement) => ({
      ...measurement,
      delta: undefined,
    }))
  }

  if (sessions.length === 0) {
    return (
      <EmptyState
        icon={FileText}
        title="Sin historial clinico"
        description="Este paciente aun no tiene sesiones registradas."
      />
    )
  }

  return (
    <div className="relative flex flex-col gap-0">
      <div className="absolute left-5 top-0 h-full w-px bg-border" aria-hidden="true" />
      {sessions.map((session) => {
        const attachments = Array.isArray(session.attachments) ? session.attachments : []
        const measurements = getSessionMeasurements(session)
        const category = getSessionCategory(session, exerciseCategories)
        const subcategory = getSessionSubcategory(session, exerciseSubcategories)

        return (
          <div key={session.id} className="relative flex gap-4 pb-8 last:pb-0">
            <div className="relative z-10 flex h-10 w-10 shrink-0 items-center justify-center rounded-full border-2 border-primary bg-card">
              <Clock className="h-4 w-4 text-primary" />
            </div>
            <Card className="flex-1">
              <CardContent className="p-4">
                <div className="mb-3 flex flex-wrap items-center gap-2">
                  <span className="text-sm font-semibold text-foreground">
                    {formatSessionDate(session.date)}
                  </span>
                  <Badge variant="outline" className="text-xs">{session.type}</Badge>
                  <span className="text-xs text-muted-foreground">{session.duration} min</span>
                  {session.templateUsed && session.templateUsed !== "none" && (
                    <Badge variant="secondary" className="text-xs">Plantilla: {session.templateUsed}</Badge>
                  )}
                </div>

                {session.objectives && (
                  <div className="mb-2">
                    <p className="mb-0.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Objetivos</p>
                    <p className="text-sm text-foreground">{session.objectives}</p>
                  </div>
                )}

                {session.techniques && (
                  <div className="mb-2">
                    <p className="mb-0.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Tecnicas</p>
                    <p className="text-sm text-foreground">{session.techniques}</p>
                  </div>
                )}

                {(category || subcategory) && (
                  <div className="mb-2">
                    <p className="mb-0.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Categoria clinica</p>
                    <div className="flex flex-wrap gap-2">
                      {category && <Badge variant="secondary" className="text-xs">{category.name}</Badge>}
                      {subcategory && <Badge variant="outline" className="text-xs">{subcategory.name}</Badge>}
                    </div>
                  </div>
                )}

                {session.evolution && (
                  <div className="mb-2">
                    <p className="mb-0.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Evolucion</p>
                    <p className="text-sm text-foreground">{session.evolution}</p>
                  </div>
                )}

                {session.notes && (
                  <div className="mb-2">
                    <p className="mb-0.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Notas</p>
                    <p className="text-sm text-muted-foreground">{session.notes}</p>
                  </div>
                )}

                {measurements.length > 0 && (
                  <div className="mb-2">
                    <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Rangos articulares</p>
                    <div className="space-y-2">
                      {measurements.map((measurement) => (
                        <div key={measurement.id} className="rounded-md border bg-muted/20 px-3 py-2 text-sm">
                          <p className="font-medium text-foreground">
                            {formatMeasurementLabel(measurement)}: {measurement.valueDegrees} grados
                          </p>
                          {typeof measurement.delta === "number" && (
                            <p className={`text-xs ${measurement.delta > 0 ? "text-emerald-600" : measurement.delta < 0 ? "text-amber-600" : "text-muted-foreground"}`}>
                              {measurement.delta > 0 ? "+" : ""}
                              {measurement.delta} grados vs sesion previa
                            </p>
                          )}
                          {measurement.notes && (
                            <p className="text-xs text-muted-foreground">{measurement.notes}</p>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {attachments.length > 0 && (
                  <div className="mb-2">
                    <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Documentos de la sesion</p>
                    <div className="flex flex-col gap-2">
                      {attachments.map((att) => (
                        <a
                          key={att.id}
                          href={att.url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex w-fit items-center gap-1.5 rounded-md bg-muted px-2.5 py-1.5 text-xs text-foreground hover:underline"
                        >
                          <Paperclip className="h-3 w-3 text-muted-foreground" />
                          {att.name}
                        </a>
                      ))}
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        )
      })}
    </div>
  )
}
