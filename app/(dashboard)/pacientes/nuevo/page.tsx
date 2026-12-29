"use client"

import { useRouter } from "next/navigation"
import { PageHeader } from "@/components/shared/page-header"
import { PatientForm } from "@/components/patients/patient-form"
import type { PatientFormData } from "@/components/patients/patient-form"
import { useClinic } from "@/lib/store"
import { toast } from "sonner"

export default function NuevoPacientePage() {
  const router = useRouter()
  const { addPatient } = useClinic()

  const handleSubmit = async (data: PatientFormData) => {
    await addPatient({
      ...data,
      emergencyContact: {
        name: data.emergencyContactName,
        phone: data.emergencyContactPhone,
        relationship: data.emergencyContactRelationship,
      },
    })
    toast.success("Paciente creado correctamente")
    router.push("/pacientes")
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Nuevo paciente" description="Registrar un nuevo paciente en la clinica" />
      <PatientForm onSubmit={handleSubmit} onCancel={() => router.push("/pacientes")} />
    </div>
  )
}
