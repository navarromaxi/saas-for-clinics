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
import { Badge } from "@/components/ui/badge"
import { clinicSupportsModule, getClinicSpecialtyConfig } from "@/lib/clinic-specialties"

export default function ConfiguracionPage() {
  const { clinic, templates } = useClinic()
  const specialty = getClinicSpecialtyConfig(clinic.clinicType)
  const showExerciseTaxonomy = clinicSupportsModule(clinic.clinicType, "exercises")
  const showSessionTypes = clinicSupportsModule(clinic.clinicType, "sessions")
  const showSessionTemplates = clinic.clinicType !== "dental"

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Configuracion"
        description={specialty.settingsDescription}
      />

      <Card className="border-dashed">
        <CardHeader className="flex flex-row items-start justify-between gap-4">
          <div>
            <CardTitle>Especialidad activa</CardTitle>
            <CardDescription>
              La experiencia visible de esta clínica depende del rubro asignado al crear su acceso.
            </CardDescription>
          </div>
          <Badge variant="secondary">{specialty.label}</Badge>
        </CardHeader>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="flex flex-col gap-6">
          <SubscriptionSettings />
          <ClinicForm />
          <BranchSettings />
          {showExerciseTaxonomy ? <ExerciseTaxonomySettings /> : null}
        </div>

        <div className="flex flex-col gap-6">
          <ScheduleSettings />
          {showSessionTypes ? <SessionTypeSettings /> : null}
          {showSessionTypes && showSessionTemplates ? (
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
          ) : (
            <Card>
              <CardHeader>
                <CardTitle>Modulos clínicos específicos</CardTitle>
                <CardDescription>
                  Los módulos propios de {specialty.label.toLowerCase()} se van a ir activando por etapas sobre este mismo enchufe.
                </CardDescription>
              </CardHeader>
            </Card>
          )}
        </div>
      </div>

      <OnlineBookingSettings />
    </div>
  )
}
