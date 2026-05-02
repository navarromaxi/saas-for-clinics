"use client"

import { Stethoscope } from "lucide-react"
import { PageHeader } from "@/components/shared/page-header"
import { StatsCards } from "@/components/dashboard/stats-cards"
import { UpcomingAppointments } from "@/components/dashboard/upcoming-appointments"
import { AlertsPanel } from "@/components/dashboard/alerts-panel"
import { RecentPatients } from "@/components/dashboard/recent-patients"
import { SessionsChart } from "@/components/dashboard/sessions-chart"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { useClinic } from "@/lib/store"
import { clinicSupportsModule, getClinicSpecialtyConfig } from "@/lib/clinic-specialties"

export default function DashboardPage() {
  const { clinic } = useClinic()
  const specialty = getClinicSpecialtyConfig(clinic.clinicType)
  const showSessionsChart = clinicSupportsModule(clinic.clinicType, "sessions")

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Dashboard"
        description={specialty.dashboardDescription}
      />
      <Card className="border-primary/20 bg-primary/5">
        <CardHeader className="flex flex-row items-start justify-between gap-4">
          <div>
            <CardTitle className="flex items-center gap-2">
              <Stethoscope className="h-5 w-5 text-primary" />
              Experiencia activa: {specialty.label}
            </CardTitle>
            <CardDescription>
              Esta clínica está usando el enchufe multiespecialidad con la configuración inicial para {specialty.label.toLowerCase()}.
            </CardDescription>
          </div>
          <Badge variant="secondary">{specialty.badge}</Badge>
        </CardHeader>
        <CardContent className="text-sm text-muted-foreground">
          {showSessionsChart
            ? "Se mantienen habilitados los módulos clínicos de fisioterapia mientras preparamos las variantes para otras especialidades."
            : "Ya ocultamos los módulos exclusivos de fisioterapia para que esta clínica trabaje sobre agenda, pacientes, cobros y reportes comunes."}
        </CardContent>
      </Card>
      <StatsCards />
      <div className="grid gap-6 lg:grid-cols-2">
        <UpcomingAppointments />
        <AlertsPanel />
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        {showSessionsChart ? <SessionsChart /> : null}
        <RecentPatients />
      </div>
    </div>
  )
}
