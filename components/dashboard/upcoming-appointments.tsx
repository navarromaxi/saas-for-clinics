"use client"

import Link from "next/link"
import { Clock } from "lucide-react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { StatusBadge } from "@/components/shared/status-badge"
import { useClinic } from "@/lib/store"
import { format } from "date-fns"

export function UpcomingAppointments() {
  const { clinic, appointments, patients } = useClinic()

  const today = format(new Date(), "yyyy-MM-dd")
  const todayAppointments = appointments
    .filter((a) => a.date === today)
    .sort((a, b) => a.startTime.localeCompare(b.startTime))

  return (
    <Card className="overflow-hidden border-border/70 shadow-sm">
      <CardHeader className="flex flex-row items-center justify-between border-b bg-muted/30 pb-4">
        <CardTitle className="text-base font-bold">
          {clinic.clinicType === "dental" ? "Agenda dental de hoy" : "Turnos de hoy"}
        </CardTitle>
        <Link href="/agenda" className="text-sm text-primary hover:underline">
          Ver agenda
        </Link>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {todayAppointments.length === 0 ? (
          <p className="py-4 text-center text-sm text-muted-foreground">No hay turnos para hoy</p>
        ) : (
          todayAppointments.map((apt) => {
            const patient = patients.find((p) => p.id === apt.patientId)
            return (
              <div key={apt.id} className="flex items-center gap-3 rounded-xl border border-border/70 p-3 transition-colors hover:bg-muted/40">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10">
                  <Clock className="h-4 w-4 text-muted-foreground" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium truncate">
                    {patient ? `${patient.firstName} ${patient.lastName}` : "Paciente"}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {apt.startTime} - {apt.endTime} | {apt.type}
                  </p>
                </div>
                <StatusBadge status={apt.status} />
              </div>
            )
          })
        )}
      </CardContent>
    </Card>
  )
}
