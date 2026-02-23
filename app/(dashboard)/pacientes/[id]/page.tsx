"use client"

import { use } from "react"
import { notFound } from "next/navigation"
import { PatientProfile } from "@/components/patients/patient-profile"
import { useClinic } from "@/lib/store"

export default function PatientDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params)
  const { getPatient } = useClinic()
  const patient = getPatient(id)

  if (!patient) {
    return (
      <div className="flex flex-col items-center justify-center py-20">
        <h2 className="text-lg font-semibold text-foreground">Paciente no encontrado</h2>
        <p className="text-sm text-muted-foreground mt-1">El paciente solicitado no existe.</p>
      </div>
    )
  }

  return <PatientProfile patient={patient} />
}
