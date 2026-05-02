"use client"

import { PageHeader } from "@/components/shared/page-header"
import { StatsCards } from "@/components/dashboard/stats-cards"
import { UpcomingAppointments } from "@/components/dashboard/upcoming-appointments"
import { AlertsPanel } from "@/components/dashboard/alerts-panel"
import { RecentPatients } from "@/components/dashboard/recent-patients"
import { SessionsChart } from "@/components/dashboard/sessions-chart"
import { useClinic } from "@/lib/store"
import { clinicSupportsModule } from "@/lib/clinic-specialties"

export default function DashboardPage() {
  const { clinic } = useClinic()
  const showSessionsChart = clinicSupportsModule(clinic.clinicType, "sessions")

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Dashboard" />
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
