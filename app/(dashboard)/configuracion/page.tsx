"use client"

import { PageHeader } from "@/components/shared/page-header"
import { ClinicForm } from "@/components/settings/clinic-form"
import { SubscriptionSettings } from "@/components/settings/subscription-settings"
import { BranchSettings } from "@/components/settings/branch-settings"
import { OnlineBookingSettings } from "@/components/settings/online-booking-settings"
import { ExerciseTaxonomySettings } from "@/components/settings/exercise-taxonomy-settings"
import { SessionTypeSettings } from "@/components/settings/session-type-settings"
import { ScheduleSettings } from "@/components/settings/schedule-settings"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { useClinic } from "@/lib/store"

export default function ConfiguracionPage() {
  const { templates } = useClinic()

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Configuracion"
        description="Ajustes generales de la clinica"
      />

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="flex flex-col gap-6">
          <SubscriptionSettings />
          <ClinicForm />
          <BranchSettings />
          <ExerciseTaxonomySettings />
        </div>

        <div className="flex flex-col gap-6">
          <ScheduleSettings />
          <SessionTypeSettings />
          <Card>
            <CardHeader>
              <CardTitle>Plantillas de sesion</CardTitle>
              <CardDescription>Plantillas predefinidas para agilizar el registro de sesiones</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="flex flex-col gap-3">
                {templates.map((tmpl) => (
                  <div key={tmpl.id} className="rounded-lg border p-3">
                    <h4 className="font-medium text-sm">{tmpl.name}</h4>
                    <p className="mt-1 text-xs text-muted-foreground line-clamp-2">
                      {tmpl.objectives}
                    </p>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </div>
      </div>

      <OnlineBookingSettings />
    </div>
  )
}
