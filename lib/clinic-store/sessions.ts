"use client"

import { useCallback } from "react"
import type { Dispatch, SetStateAction, MutableRefObject } from "react"
import { assertPersistedId } from "../mutation-feedback"
import type { createRetryableCreates } from "../retryable-mutation"
import type { Session, Clinic, SessionType, DentalConsultation } from "../types"
import { createSessionInSupabase, deleteSessionInSupabase, updateSessionInSupabase } from "../supabase/sessions"
import { createSessionTypeInSupabase, deleteSessionTypeInSupabase, updateSessionTypeInSupabase } from "../supabase/session-types"
import { createDentalConsultationInSupabase, deleteDentalConsultationInSupabase, updateDentalConsultationInSupabase } from "../supabase/dental-consultations"
import { generateId } from "./helpers"

export function useSessionActions({ supabaseEnabled, clinic, sessions, setSessions, dentalConsultations, setDentalConsultations, setSessionTypes, pendingCreates }: {
  supabaseEnabled: boolean
  clinic: Clinic
  sessions: Session[]
  setSessions: Dispatch<SetStateAction<Session[]>>
  dentalConsultations: DentalConsultation[]
  setDentalConsultations: Dispatch<SetStateAction<DentalConsultation[]>>
  setSessionTypes: Dispatch<SetStateAction<SessionType[]>>
  pendingCreates: MutableRefObject<ReturnType<typeof createRetryableCreates>>
}) {
  // Sessions
  const addSession = useCallback(async (data: Omit<Session, "id" | "clinicId" | "createdAt">) => {
    const session: Session = supabaseEnabled ? await pendingCreates.current.run(JSON.stringify(["session", clinic.id, data]), (id) => createSessionInSupabase(clinic.id, data, id)) : { ...data, id: generateId("ses"), clinicId: clinic.id, createdAt: new Date().toISOString().split("T")[0] }
    setSessions(prev => [...prev.filter((item) => item.id !== session.id), session])

    return session
  }, [clinic.id, supabaseEnabled, setSessions, pendingCreates])

  const updateSession = useCallback(async (id: string, data: Partial<Session>) => {
    if (supabaseEnabled) {
      assertPersistedId(id)
      await updateSessionInSupabase(id, { ...data, clinicId: clinic.id })
    }
    setSessions(prev => prev.map(s => s.id === id ? { ...s, ...data } : s))

  }, [clinic.id, supabaseEnabled, setSessions])

  const deleteSession = useCallback(async (id: string) => {
    if (supabaseEnabled) {
      assertPersistedId(id)
      await deleteSessionInSupabase(id)
    }
    setSessions(prev => prev.filter(s => s.id !== id))

  }, [supabaseEnabled, setSessions])

  const getPatientSessions = useCallback((patientId: string) => {
    return sessions.filter(s => s.patientId === patientId).sort((a, b) => b.date.localeCompare(a.date))
  }, [sessions])

  const addSessionType = useCallback(async (data: Omit<SessionType, "id" | "clinicId">) => {
    const sessionType: SessionType = supabaseEnabled ? await createSessionTypeInSupabase(clinic.id, data) : {
      ...data,
      id: generateId("stype"),
      clinicId: clinic.id,
    }
    setSessionTypes((prev) =>
      [...prev, sessionType].sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name)),
    )

    return sessionType
  }, [clinic.id, supabaseEnabled, setSessionTypes])

  const updateSessionType = useCallback(async (id: string, data: Partial<SessionType>) => {
    if (supabaseEnabled) {
      assertPersistedId(id)
      await updateSessionTypeInSupabase(id, data)
    }
    setSessionTypes((prev) =>
      prev
        .map((item) => (item.id === id ? { ...item, ...data } : item))
        .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name)),
    )

  }, [supabaseEnabled, setSessionTypes])

  const deleteSessionType = useCallback(async (id: string) => {
    if (supabaseEnabled) {
      assertPersistedId(id)
      await deleteSessionTypeInSupabase(id)
    }
    setSessionTypes((prev) => prev.filter((item) => item.id !== id))

  }, [supabaseEnabled, setSessionTypes])

  const addDentalConsultation = useCallback(async (data: Omit<DentalConsultation, "id" | "clinicId" | "createdAt">) => {
    if (supabaseEnabled) {
      const remoteConsultation = await pendingCreates.current.run(
        JSON.stringify(["dental-consultation", clinic.id, data]),
        (id) => createDentalConsultationInSupabase(clinic.id, data, id),
      )
      setDentalConsultations((prev) => [remoteConsultation, ...prev.filter((item) => item.id !== remoteConsultation.id)])
      return remoteConsultation
    }

    const consultation: DentalConsultation = {
      ...data,
      id: generateId("dcon"),
      clinicId: clinic.id,
      createdAt: new Date().toISOString().split("T")[0],
    }
    setDentalConsultations((prev) => [consultation, ...prev])
    return consultation
  }, [clinic.id, supabaseEnabled, setDentalConsultations, pendingCreates])

  const updateDentalConsultation = useCallback(async (id: string, data: Partial<DentalConsultation>) => {
    if (supabaseEnabled) {
      assertPersistedId(id)
      await updateDentalConsultationInSupabase(id, data)
    }
    setDentalConsultations((prev) =>
      prev
        .map((consultation) => (consultation.id === id ? { ...consultation, ...data } : consultation))
        .sort((a, b) => b.date.localeCompare(a.date)),
    )

  }, [supabaseEnabled, setDentalConsultations])

  const deleteDentalConsultation = useCallback(async (id: string) => {
    if (supabaseEnabled) {
      assertPersistedId(id)
      await deleteDentalConsultationInSupabase(id)
    }
    setDentalConsultations((prev) => prev.filter((consultation) => consultation.id !== id))

  }, [supabaseEnabled, setDentalConsultations])

  const getPatientDentalConsultations = useCallback((patientId: string) => {
    return dentalConsultations
      .filter((consultation) => consultation.patientId === patientId)
      .sort((a, b) => b.date.localeCompare(a.date))
  }, [dentalConsultations])

  return { addSession, updateSession, deleteSession, getPatientSessions, addSessionType, updateSessionType, deleteSessionType, addDentalConsultation, updateDentalConsultation, deleteDentalConsultation, getPatientDentalConsultations }
}
