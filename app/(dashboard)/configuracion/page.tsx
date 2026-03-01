"use client"

import { PageHeader } from "@/components/shared/page-header"
import { ClinicForm } from "@/components/settings/clinic-form"
import { BranchSettings } from "@/components/settings/branch-settings"
import { ExerciseTaxonomySettings } from "@/components/settings/exercise-taxonomy-settings"
import { ScheduleSettings } from "@/components/settings/schedule-settings"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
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
          <ClinicForm />
          <BranchSettings />
          <ExerciseTaxonomySettings />
        </div>

        <div className="flex flex-col gap-6">
          <ScheduleSettings />
          <Card>
            <CardHeader>
              <CardTitle>Tipos de sesion</CardTitle>
              <CardDescription>Tipos de sesion disponibles para agendar</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="flex flex-wrap gap-2">
                {["Evaluacion inicial", "Sesion de tratamiento", "Control", "Alta kinesiologica", "Reevaluacion"].map(
                  (type) => (
                    <Badge key={type} variant="outline" className="text-sm py-1.5 px-3">
                      {type}
                    </Badge>
                  )
                )}
              </div>
            </CardContent>
          </Card>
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
    </div>
  )
}
