"use client"

import { use } from "react"
import { PatientProfile } from "@/components/patients/patient-profile"
import { useClinic } from "@/lib/store"

export default function PatientDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams?: Promise<{ tab?: string }>
}) {
  const { id } = use(params)
  const resolvedSearchParams = use<{ tab?: string }>(searchParams ?? Promise.resolve({}))
  const allowedTabs = new Set(["historia", "sesiones", "consultas", "agenda-futura", "pagos", "informes", "datos", "odontologia"])
  const initialTab = allowedTabs.has(resolvedSearchParams.tab ?? "") ? (resolvedSearchParams.tab as any) : "historia"
  const { getPatient } = useClinic()
  const patient = getPatient(id)

  if (!patient) {
    return (
      <div className="flex flex-col items-center justify-center py-20">
        <h2 className="text-lg font-semibold text-foreground">Paciente no encontrado</h2>
        <p className="mt-1 text-sm text-muted-foreground">El paciente solicitado no existe.</p>
      </div>
    )
  }

  return <PatientProfile patient={patient} initialTab={initialTab} />
}
