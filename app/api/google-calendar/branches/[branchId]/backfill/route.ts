import { NextRequest, NextResponse } from "next/server"
import { requireBranchAccess } from "@/lib/google-calendar-backend"
import {
  createGoogleCalendarEventFromRefreshToken,
  deleteGoogleCalendarEventFromRefreshToken,
  getRefreshTokenFromRecord,
  type GoogleCalendarEventInput,
  updateGoogleCalendarEventFromRefreshToken,
} from "@/lib/google-calendar-server"
import { getServiceRoleSupabaseClient } from "@/lib/supabase/server"

export const runtime = "nodejs"

type BackfillAppointmentPayload = {
  appointmentId: string
  status: "programado" | "realizado" | "cancelado" | "no_asistio"
  googleCalendarId?: string
  googleEventId?: string
  event?: GoogleCalendarEventInput
}

type BackfillBody = {
  appointments?: BackfillAppointmentPayload[]
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ branchId: string }> },
) {
  const { branchId } = await context.params

  try {
    const access = await requireBranchAccess(request, branchId)
    const body = await request.json() as BackfillBody
    const appointments = body.appointments ?? []

    if (appointments.length === 0) {
      return NextResponse.json({ syncedCount: 0, updatedAppointments: [] })
    }

    const supabase = getServiceRoleSupabaseClient() as any
    const { data: connection, error: connectionError } = await supabase
      .from("branch_google_connections")
      .select("encrypted_refresh_token")
      .eq("branch_id", branchId)
      .maybeSingle()

    if (connectionError || !connection?.encrypted_refresh_token) {
      return NextResponse.json({ error: "La sucursal no tiene una cuenta Google conectada" }, { status: 400 })
    }

    const refreshToken = getRefreshTokenFromRecord(connection)
    const targetCalendarId = access.branch.google_calendar_id
    if (!targetCalendarId) {
      return NextResponse.json({ error: "La sucursal no tiene un calendario seleccionado" }, { status: 400 })
    }

    const updatedAppointments: Array<{ appointmentId: string; googleCalendarId: string | null; googleEventId: string | null }> = []
    let syncedCount = 0

    for (const appointment of appointments) {
      if (appointment.status === "cancelado") {
        if (appointment.googleCalendarId && appointment.googleEventId) {
          await deleteGoogleCalendarEventFromRefreshToken(
            refreshToken,
            appointment.googleCalendarId,
            appointment.googleEventId,
          )
          await supabase
            .from("appointments")
            .update({
              google_calendar_id: null,
              google_event_id: null,
            })
            .eq("id", appointment.appointmentId)
          updatedAppointments.push({
            appointmentId: appointment.appointmentId,
            googleCalendarId: null,
            googleEventId: null,
          })
          syncedCount += 1
        }
        continue
      }

      if (!appointment.event) {
        continue
      }

      if (appointment.googleCalendarId && appointment.googleEventId) {
        await updateGoogleCalendarEventFromRefreshToken(
          refreshToken,
          appointment.googleCalendarId,
          appointment.googleEventId,
          appointment.event,
        )
        updatedAppointments.push({
          appointmentId: appointment.appointmentId,
          googleCalendarId: appointment.googleCalendarId,
          googleEventId: appointment.googleEventId,
        })
        syncedCount += 1
        continue
      }

      const created = await createGoogleCalendarEventFromRefreshToken(
        refreshToken,
        targetCalendarId,
        appointment.event,
      )

      await supabase
        .from("appointments")
        .update({
          google_calendar_id: targetCalendarId,
          google_event_id: created.id,
        })
        .eq("id", appointment.appointmentId)

      updatedAppointments.push({
        appointmentId: appointment.appointmentId,
        googleCalendarId: targetCalendarId,
        googleEventId: created.id,
      })
      syncedCount += 1
    }

    return NextResponse.json({
      syncedCount,
      updatedAppointments,
    })
  } catch (error) {
    console.error("Google Calendar backfill error", error)
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "No se pudieron sincronizar los turnos previos" },
      { status: 500 },
    )
  }
}
