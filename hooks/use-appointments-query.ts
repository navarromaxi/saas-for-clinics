"use client"

import { useCallback } from "react"
import { useClinic } from "@/lib/store"
import { isSupabaseConfigured } from "@/lib/supabase/client"
import { fetchAppointmentsFromSupabase, type AppointmentQuery } from "@/lib/supabase/appointments"
import { useRemoteQuery } from "./use-remote-query"

export function useAppointmentsQuery({ from, to, branchId, status }: AppointmentQuery) {
  const { clinic, appointments, appointmentRevision } = useClinic()
  const enabled = isSupabaseConfigured()
  const query = useCallback(() => fetchAppointmentsFromSupabase(clinic.id, { from, to, branchId, status }), [clinic.id, from, to, branchId, status])
  const result = useRemoteQuery(JSON.stringify([clinic.id, from, to, branchId, status, appointmentRevision]), query, enabled)
  return { ...result, appointments: enabled ? result.data ?? [] : appointments.filter((item) =>
    (!from || item.date >= from) && (!to || item.date <= to) && (!branchId || item.branchId === branchId) && (!status || item.status === status)) }
}
