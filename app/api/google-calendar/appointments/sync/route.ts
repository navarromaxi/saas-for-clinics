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

type SyncPayload = {
  appointmentId: string
  branchId: string
  action: "upsert" | "delete"
  googleCalendarId?: string
  googleEventId?: string
  event?: GoogleCalendarEventInput
  clearStoredEvent?: boolean
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json() as SyncPayload
    if (!body.branchId || !body.appointmentId || !body.action) {
      return NextResponse.json({ error: "Faltan datos para sincronizar el turno" }, { status: 400 })
    }

    const access = await requireBranchAccess(request, body.branchId)
    const supabase = getServiceRoleSupabaseClient() as any
    const { data: connection, error: connectionError } = await supabase
      .from("branch_google_connections")
      .select("encrypted_refresh_token")
      .eq("branch_id", body.branchId)
      .maybeSingle()

    if (connectionError || !connection?.encrypted_refresh_token) {
      return NextResponse.json({ synced: false, reason: "branch_not_connected" })
    }

    const refreshToken = getRefreshTokenFromRecord(connection)
    const targetCalendarId = body.googleCalendarId || access.branch.google_calendar_id
    if (!targetCalendarId) {
      return NextResponse.json({ synced: false, reason: "calendar_not_selected" })
    }

    if (body.action === "delete") {
      if (body.googleCalendarId && body.googleEventId) {
        await deleteGoogleCalendarEventFromRefreshToken(
          refreshToken,
          body.googleCalendarId,
          body.googleEventId,
        )
      }

      if (body.clearStoredEvent) {
        await supabase
          .from("appointments")
          .update({
            google_calendar_id: null,
            google_event_id: null,
          })
          .eq("id", body.appointmentId)
      }

      return NextResponse.json({ synced: true, googleCalendarId: null, googleEventId: null })
    }

    if (!body.event) {
      return NextResponse.json({ error: "Falta el payload del evento para Google" }, { status: 400 })
    }

    if (body.googleCalendarId && body.googleEventId) {
      await updateGoogleCalendarEventFromRefreshToken(
        refreshToken,
        body.googleCalendarId,
        body.googleEventId,
        body.event,
      )
      return NextResponse.json({
        synced: true,
        googleCalendarId: body.googleCalendarId,
        googleEventId: body.googleEventId,
      })
    }

    const created = await createGoogleCalendarEventFromRefreshToken(refreshToken, targetCalendarId, body.event)
    await supabase
      .from("appointments")
      .update({
        google_calendar_id: targetCalendarId,
        google_event_id: created.id,
      })
      .eq("id", body.appointmentId)

    return NextResponse.json({
      synced: true,
      googleCalendarId: targetCalendarId,
      googleEventId: created.id,
    })
  } catch (error) {
    console.error("Google Calendar sync error", error)
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "No se pudo sincronizar el turno con Google" },
      { status: 500 },
    )
  }
}
