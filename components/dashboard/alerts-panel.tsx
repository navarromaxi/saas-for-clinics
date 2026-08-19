"use client"

import { AlertTriangle, Calendar } from "lucide-react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { useClinic } from "@/lib/store"
import { format, addDays } from "date-fns"

export function AlertsPanel() {
  const { clinic, appointments, patients } = useClinic()

  const tomorrow = format(addDays(new Date(), 1), "yyyy-MM-dd")
  const tomorrowAppointments = appointments
    .filter((a) => a.date === tomorrow && a.status === "programado")
    .sort((a, b) => a.startTime.localeCompare(b.startTime))

  return (
    <Card className="overflow-hidden border-border/70 shadow-sm">
      <CardHeader className="flex flex-row items-center gap-2 border-b bg-muted/30 pb-4">
        <AlertTriangle className="h-4 w-4 text-warning" />
        <CardTitle className="text-base font-semibold">
          {clinic.clinicType === "dental" ? "Alertas - Agenda de manana" : "Alertas - Turnos de manana"}
        </CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-2">
        {tomorrowAppointments.length === 0 ? (
          <p className="py-4 text-center text-sm text-muted-foreground">No hay turnos programados para manana</p>
        ) : (
          <>
            <p className="text-sm text-muted-foreground mb-1">
              {tomorrowAppointments.length} turno{tomorrowAppointments.length !== 1 ? "s" : ""} programado{tomorrowAppointments.length !== 1 ? "s" : ""} para manana
            </p>
            {tomorrowAppointments.map((apt) => {
              const patient = patients.find((p) => p.id === apt.patientId)
              return (
                <div key={apt.id} className="flex items-center gap-3 rounded-xl border border-amber-100 bg-amber-50/60 p-3">
                  <Calendar className="h-4 w-4 text-primary" />
                  <div className="flex-1 min-w-0">
                    <span className="text-sm font-medium">
                      {patient ? `${patient.firstName} ${patient.lastName}` : "Paciente"}
                    </span>
                    <span className="ml-2 text-xs text-muted-foreground">
                      {apt.startTime} - {apt.endTime}
                    </span>
                  </div>
                </div>
              )
            })}
          </>
        )}
      </CardContent>
    </Card>
  )
}
