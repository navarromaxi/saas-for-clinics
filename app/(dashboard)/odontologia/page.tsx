"use client"

import Link from "next/link"
import { ArrowRight, CalendarDays, ReceiptText, Smile, Users } from "lucide-react"
import { PageHeader } from "@/components/shared/page-header"
import { SpecialtyLockedState } from "@/components/shared/specialty-locked-state"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { useClinic } from "@/lib/store"

export default function OdontologiaPage() {
  const { clinic, patients, appointments, billingPlans } = useClinic()

  if (clinic.clinicType !== "dental") {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title="Odontología" />
        <SpecialtyLockedState
          title="Odontología solo está disponible para clínicas dentales"
          description="Asigna la especialidad dental a la clínica para habilitar este módulo."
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

  const totalTreatmentItems = patients.reduce((sum, patient) => sum + (patient.dentalTreatments?.length ?? 0), 0)
  const totalTreatmentBudget = patients.reduce(
    (sum, patient) =>
      sum + (patient.dentalTreatments ?? [])
        .filter((item) => item.status !== "cancelado")
        .reduce((patientSum, item) => patientSum + item.amount, 0),
    0,
  )

  const pendingRequests = appointments.filter((appointment) => appointment.status === "pendiente_confirmacion").length
  const patientsWithBudget = patients.filter((patient) => (patient.dentalTreatments?.length ?? 0) > 0).length

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Odontología" />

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
              <p className="text-sm text-muted-foreground">Presupuesto dental</p>
              <p className="text-2xl font-bold">${totalTreatmentBudget.toLocaleString("es-AR")}</p>
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.05fr_0.95fr]">
        <Card>
          <CardHeader>
            <CardTitle>Pacientes a completar</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {patients.slice(0, 6).map((patient) => (
              <div key={patient.id} className="flex items-center justify-between rounded-lg border p-3">
                <div>
                  <p className="text-sm font-medium">{patient.firstName} {patient.lastName}</p>
                  <p className="text-xs text-muted-foreground">
                    {patient.dentalChiefComplaint || (patient.dentalOdontogram?.length ? `${patient.dentalOdontogram.length} piezas registradas` : "Sin motivo de consulta cargado")}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {patient.dentalTreatments?.length ? `${patient.dentalTreatments.length} tratamientos presupuestados` : "Sin presupuesto cargado"}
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
            <CardTitle>Accesos rápidos</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-3 sm:grid-cols-2">
            <Button asChild variant="outline" className="justify-between">
              <Link href="/pacientes">
                Pacientes
                <ArrowRight className="h-4 w-4" />
              </Link>
            </Button>
            <Button asChild variant="outline" className="justify-between">
              <Link href="/planes">
                Tratamientos
                <ArrowRight className="h-4 w-4" />
              </Link>
            </Button>
            <Button asChild variant="outline" className="justify-between">
              <Link href="/agenda">
                Agenda
                <ArrowRight className="h-4 w-4" />
              </Link>
            </Button>
            <Button asChild variant="outline" className="justify-between">
              <Link href="/pagos">
                Pagos
                <ArrowRight className="h-4 w-4" />
              </Link>
            </Button>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Panorama económico dental</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-3">
          <div className="rounded-xl border bg-muted/20 p-4">
            <p className="text-sm text-muted-foreground">Ítems de tratamiento</p>
            <p className="mt-1 text-2xl font-bold">{totalTreatmentItems}</p>
          </div>
          <div className="rounded-xl border bg-muted/20 p-4">
            <p className="text-sm text-muted-foreground">Catálogo configurado</p>
            <p className="mt-1 text-2xl font-bold">{billingPlans.length}</p>
          </div>
          <div className="rounded-xl border bg-muted/20 p-4">
            <p className="text-sm text-muted-foreground">Pacientes con presupuesto</p>
            <p className="mt-1 text-2xl font-bold">{patientsWithBudget}</p>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
