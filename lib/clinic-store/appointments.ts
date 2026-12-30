"use client"

import { useCallback } from "react"
import type { Dispatch, SetStateAction } from "react"
import { assertPersistedId } from "../mutation-feedback"
import type { Appointment, Clinic } from "../types"
import { createAppointmentInSupabase, deleteAppointmentInSupabase, updateAppointmentInSupabase } from "../supabase/appointments"
import { generateId } from "./helpers"

export function useAppointmentActions({ supabaseEnabled, clinic, appointments, setAppointments, setAppointmentRevision }: {
  supabaseEnabled: boolean
  clinic: Clinic
  appointments: Appointment[]
  setAppointments: Dispatch<SetStateAction<Appointment[]>>
  setAppointmentRevision: Dispatch<SetStateAction<number>>
}) {
  // Appointments
  const addAppointment = useCallback(async (data: Omit<Appointment, "id" | "clinicId">) => {
    if (supabaseEnabled) {
      const remoteAppointment = await createAppointmentInSupabase(clinic.id, data)
      setAppointments((prev) => [...prev, remoteAppointment])
      setAppointmentRevision((value) => value + 1)
      return remoteAppointment
    }

    const appointment: Appointment = { ...data, id: generateId("apt"), clinicId: clinic.id }
    setAppointments(prev => [...prev, appointment])
    return appointment
  }, [clinic.id, supabaseEnabled, setAppointments, setAppointmentRevision])

  const updateAppointment = useCallback(async (id: string, data: Partial<Appointment>) => {
    if (supabaseEnabled) {
      assertPersistedId(id)
      await updateAppointmentInSupabase(id, data)
    }
    setAppointmentRevision((value) => value + 1)
    setAppointments(prev => prev.map(a => a.id === id ? { ...a, ...data } : a))

  }, [supabaseEnabled, setAppointments, setAppointmentRevision])

  const deleteAppointment = useCallback(async (id: string) => {
    if (supabaseEnabled) {
      assertPersistedId(id)
      await deleteAppointmentInSupabase(id)
    }
    setAppointmentRevision((value) => value + 1)
    setAppointments(prev => prev.filter(a => a.id !== id))

  }, [supabaseEnabled, setAppointments, setAppointmentRevision])

  const getAppointmentsByDate = useCallback((date: string) => {
    return appointments.filter(a => a.date === date).sort((a, b) => a.startTime.localeCompare(b.startTime))
  }, [appointments])

  return { addAppointment, updateAppointment, deleteAppointment, getAppointmentsByDate }
}
