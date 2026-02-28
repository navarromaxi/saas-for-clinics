"use client"

import { FileText, Paperclip, Clock } from "lucide-react"
import { Card, CardContent } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { EmptyState } from "@/components/shared/empty-state"
import { useClinic } from "@/lib/store"
import { format, isValid, parseISO } from "date-fns"
import { es } from "date-fns/locale"
import { getMeasurementComparisonsBySession, formatMeasurementLabel } from "@/lib/session-measurements"

interface ClinicalHistoryProps {
  patientId: string
}

export function ClinicalHistory({ patientId }: ClinicalHistoryProps) {
  const { getPatientSessions } = useClinic()
  const sessions = getPatientSessions(patientId)
  const measurementComparisons = getMeasurementComparisonsBySession(sessions)

  const formatSessionDate = (value: string) => {
    const parsedDate = parseISO(value)
    if (!isValid(parsedDate)) return "Fecha invalida"
    return format(parsedDate, "d 'de' MMMM, yyyy", { locale: es })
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
        const measurements = measurementComparisons.get(session.id) ?? []

        return (
          <div key={session.id} className="relative flex gap-4 pb-8 last:pb-0">
            <div className="relative z-10 flex h-10 w-10 shrink-0 items-center justify-center rounded-full border-2 border-primary bg-card">
              <Clock className="h-4 w-4 text-primary" />
            </div>
            <Card className="flex-1">
              <CardContent className="p-4">
                <div className="flex flex-wrap items-center gap-2 mb-3">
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
                    <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-0.5">Objetivos</p>
                    <p className="text-sm text-foreground">{session.objectives}</p>
                  </div>
                )}

                {session.techniques && (
                  <div className="mb-2">
                    <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-0.5">Tecnicas</p>
                    <p className="text-sm text-foreground">{session.techniques}</p>
                  </div>
                )}

                {session.evolution && (
                  <div className="mb-2">
                    <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-0.5">Evolucion</p>
                    <p className="text-sm text-foreground">{session.evolution}</p>
                  </div>
                )}

                {session.notes && (
                  <div className="mb-2">
                    <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-0.5">Notas</p>
                    <p className="text-sm text-muted-foreground">{session.notes}</p>
                  </div>
                )}

                {measurements.length > 0 && (
                  <div className="mb-2">
                    <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-1">Rangos articulares</p>
                    <div className="space-y-2">
                      {measurements.map((measurement) => (
                        <div key={measurement.id} className="rounded-md border bg-muted/20 px-3 py-2 text-sm">
                          <p className="font-medium text-foreground">
                            {formatMeasurementLabel(measurement)}: {measurement.valueDegrees}°
                          </p>
                          {typeof measurement.delta === "number" && (
                            <p className={`text-xs ${measurement.delta > 0 ? "text-emerald-600" : measurement.delta < 0 ? "text-amber-600" : "text-muted-foreground"}`}>
                              {measurement.delta > 0 ? "+" : ""}
                              {measurement.delta}° vs sesion previa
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
                    <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-1">Documentos de la sesion</p>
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
