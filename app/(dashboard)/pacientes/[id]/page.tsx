"use client"

import { use, useEffect, useState } from "react"
import { PatientProfile } from "@/components/patients/patient-profile"
import { useClinic } from "@/lib/store"
import { isSupabaseConfigured } from "@/lib/supabase/client"
import { getCurrentClinicContext } from "@/lib/supabase/context"
import { fetchPatientByIdFromSupabase } from "@/lib/supabase/patients"
import type { Patient } from "@/lib/types"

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
  const { authReady, getPatient, isAuthenticated } = useClinic()
  const supabaseEnabled = isSupabaseConfigured()
  const storePatient = getPatient(id)
  const [patient, setPatient] = useState<Patient | undefined>(storePatient)
  const [loading, setLoading] = useState(supabaseEnabled && !storePatient)

  useEffect(() => {
    if (storePatient) {
      setPatient(storePatient)
    }
  }, [storePatient])

  useEffect(() => {
    if (!supabaseEnabled) {
      setLoading(false)
      return
    }
    if (!authReady || !isAuthenticated) return

    let cancelled = false

    const loadPatient = async () => {
      setLoading(true)
      try {
        const clinicContext = await getCurrentClinicContext()
        if (cancelled) return
        const remotePatient = await fetchPatientByIdFromSupabase(clinicContext.clinicId, id)
        if (cancelled) return
        setPatient(remotePatient)
      } catch (error) {
        console.error("No se pudo cargar detalle del paciente", error)
        if (!cancelled && !storePatient) {
          setPatient(undefined)
        }
      } finally {
        if (!cancelled) {
          setLoading(false)
        }
      }
    }

    void loadPatient()

    return () => {
      cancelled = true
    }
  }, [authReady, id, isAuthenticated, storePatient, supabaseEnabled])

  if (loading && !patient) {
    return (
      <div className="flex flex-col items-center justify-center py-20">
        <h2 className="text-lg font-semibold text-foreground">Cargando paciente...</h2>
        <p className="mt-1 text-sm text-muted-foreground">Estamos cargando la ficha completa del paciente.</p>
      </div>
    )
  }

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
