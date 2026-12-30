"use client"

import { useCallback } from "react"
import type { Dispatch, SetStateAction, MutableRefObject } from "react"
import { assertPersistedId } from "../mutation-feedback"
import type { createRetryableCreates } from "../retryable-mutation"
import type { Patient, PatientReport, Clinic } from "../types"
import { createPatientInSupabase, deletePatientInSupabase, updatePatientInSupabase } from "../supabase/patients"
import { createPatientReportInSupabase } from "../supabase/patient-reports"
import { generateId } from "./helpers"

export function usePatientActions({ supabaseEnabled, clinic, patients, setPatients, patientReports, setPatientReports, pendingCreates }: {
  supabaseEnabled: boolean
  clinic: Clinic
  patients: Patient[]
  setPatients: Dispatch<SetStateAction<Patient[]>>
  patientReports: PatientReport[]
  setPatientReports: Dispatch<SetStateAction<PatientReport[]>>
  pendingCreates: MutableRefObject<ReturnType<typeof createRetryableCreates>>
}) {
  // Patients
  const addPatient = useCallback(async (data: Omit<Patient, "id" | "clinicId" | "createdAt" | "updatedAt">) => {
    const now = new Date().toISOString().split("T")[0]
    const patient: Patient = supabaseEnabled ? await pendingCreates.current.run(
      JSON.stringify(["patient", clinic.id, data]), (id) => createPatientInSupabase(clinic.id, data, id),
    ) : {
      ...data,
      attachments: data.attachments ?? [],
      id: generateId("pat"),
      clinicId: clinic.id,
      createdAt: now,
      updatedAt: now,
    }
    setPatients(prev => [...prev.filter((item) => item.id !== patient.id), patient])

    return patient
  }, [clinic.id, supabaseEnabled, setPatients, pendingCreates])

  const updatePatient = useCallback(async (id: string, data: Partial<Patient>) => {
    if (supabaseEnabled) {
      assertPersistedId(id)
      await updatePatientInSupabase(id, { ...data, clinicId: clinic.id })
    }
    setPatients(prev => prev.map(p => p.id === id ? { ...p, ...data, updatedAt: new Date().toISOString().split("T")[0] } : p))

  }, [clinic.id, supabaseEnabled, setPatients])

  const deletePatient = useCallback(async (id: string) => {
    if (supabaseEnabled) {
      assertPersistedId(id)
      await deletePatientInSupabase(id)
    }
    setPatients(prev => prev.filter(p => p.id !== id))

  }, [supabaseEnabled, setPatients])

  const getPatient = useCallback((id: string) => {
    return patients.find(p => p.id === id)
  }, [patients])

  const searchPatients = useCallback((query: string) => {
    if (!query) return patients
    const q = query.toLowerCase()
    return patients.filter(p =>
      p.cedula.toLowerCase().includes(q) ||
      p.firstName.toLowerCase().includes(q) ||
      p.lastName.toLowerCase().includes(q) ||
      `${p.firstName} ${p.lastName}`.toLowerCase().includes(q)
    )
  }, [patients])

  const addPatientReport = useCallback(async (data: Omit<PatientReport, "id" | "clinicId" | "createdAt">) => {
    const createdAt = new Date().toISOString().split("T")[0]
    const report: PatientReport = {
      ...data,
      id: generateId("rep"),
      clinicId: clinic.id,
      createdAt,
    }

    if (supabaseEnabled) {
      const remoteReport = await createPatientReportInSupabase(clinic.id, data)
      setPatientReports((prev) => [remoteReport, ...prev])
      return remoteReport
    }

    setPatientReports((prev) => [report, ...prev])
    return report
  }, [clinic.id, supabaseEnabled, setPatientReports])

  const getPatientReports = useCallback((patientId: string) => {
    return patientReports
      .filter((report) => report.patientId === patientId)
      .sort((a, b) => b.date.localeCompare(a.date))
  }, [patientReports])

  return { addPatient, updatePatient, deletePatient, getPatient, searchPatients, addPatientReport, getPatientReports }
}
