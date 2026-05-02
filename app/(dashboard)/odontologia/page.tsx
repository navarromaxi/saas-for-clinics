"use client"

import Link from "next/link"
import { Smile, Users, CalendarDays, ReceiptText, ArrowRight } from "lucide-react"
import { useClinic } from "@/lib/store"
import { PageHeader } from "@/components/shared/page-header"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { SpecialtyLockedState } from "@/components/shared/specialty-locked-state"

export default function OdontologiaPage() {
  const { clinic, patients, appointments, billingPlans } = useClinic()

  if (clinic.clinicType !== "dental") {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title="Odontología" description="Módulo específico para clínicas dentales." />
        <SpecialtyLockedState
          title="Odontología solo está disponible para clínicas dentales"
          description="Este espacio se activa cuando la clínica tiene asignada la especialidad dental."
        />
      </div>
    )
  }

  const patientsWithDentalRecord = patients.filter(
    (patient) =>
      Boolean(patient.dentalChiefComplaint) ||
      Boolean(patient.dentalOdontogram?.length) ||
      Boolean(patient.dentalOdontogramSummary) ||
      Boolean(patient.dentalTreatmentPlan),
  ).length

  const pendingRequests = appointments.filter((appointment) => appointment.status === "pendiente_confirmacion").length

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Odontología"
        description="Vista clínica dental inicial para organizar fichas odontológicas, tratamientos y agenda."
      />

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <Card>
          <CardContent className="flex items-center gap-4 p-5">
            <div className="rounded-xl bg-primary/10 p-3 text-primary">
              <Users className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Pacientes dentales</p>
              <p className="text-2xl font-bold">{patients.length}</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center gap-4 p-5">
            <div className="rounded-xl bg-emerald-50 p-3 text-emerald-600">
              <Smile className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Fichas odontológicas</p>
              <p className="text-2xl font-bold">{patientsWithDentalRecord}</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center gap-4 p-5">
            <div className="rounded-xl bg-sky-50 p-3 text-sky-600">
              <CalendarDays className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Solicitudes pendientes</p>
              <p className="text-2xl font-bold">{pendingRequests}</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center gap-4 p-5">
            <div className="rounded-xl bg-amber-50 p-3 text-amber-600">
              <ReceiptText className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Tratamientos cargados</p>
              <p className="text-2xl font-bold">{billingPlans.length}</p>
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.05fr_0.95fr]">
        <Card>
          <CardHeader>
            <CardTitle>Pacientes a completar</CardTitle>
            <CardDescription>
              Completa la nueva ficha odontológica desde la ficha del paciente para ir armando la base clínica dental.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {patients.slice(0, 6).map((patient) => (
              <div key={patient.id} className="flex items-center justify-between rounded-lg border p-3">
                <div>
                  <p className="text-sm font-medium">{patient.firstName} {patient.lastName}</p>
                  <p className="text-xs text-muted-foreground">
                    {patient.dentalChiefComplaint || (patient.dentalOdontogram?.length ? `${patient.dentalOdontogram.length} piezas registradas` : "Sin motivo de consulta cargado")}
                  </p>
                </div>
                <Button asChild variant="outline" size="sm">
                  <Link href={`/pacientes/${patient.id}?tab=odontologia`}>
                    Abrir ficha
                    <ArrowRight className="ml-2 h-3.5 w-3.5" />
                  </Link>
                </Button>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Siguiente paso clínico</CardTitle>
            <CardDescription>
              Ya quedó lista la base para trabajar por pieza dental y seguir luego con presupuestos por tratamiento.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 text-sm text-muted-foreground">
            <p>Ya quedó disponible una ficha odontológica básica por paciente.</p>
            <p>Ahora cada paciente puede tener su odontograma por pieza directamente en la pestaña <strong className="text-foreground">Odontología</strong>.</p>
            <p>Los tratamientos se siguen gestionando desde la solapa <strong className="text-foreground">Tratamientos</strong>.</p>
            <p>La agenda, los pagos y las solicitudes online siguen siendo compartidos con el núcleo común.</p>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
