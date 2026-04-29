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

function isMissingGoogleEventError(error: unknown) {
  const message = error instanceof Error ? error.message : String(error ?? "")
  return message.includes("(Google: deleted)") || message.includes("(Google: notFound)")
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json() as SyncPayload
    if (!body.branchId || !body.appointmentId || !body.action) {
      return NextResponse.json({ error: "Faltan datos para sincronizar el turno" }, { status: 400 })
    }

    const access = await requireBranchAccess(request, body.branchId)
    const supabase = getServiceRoleSupabaseClient() as any
    const { data: appointmentRow } = await supabase
      .from("appointments")
      .select("google_calendar_id, google_event_id, branch_id")
      .eq("id", body.appointmentId)
      .maybeSingle()
    const { data: connection, error: connectionError } = await supabase
      .from("branch_google_connections")
      .select("encrypted_refresh_token")
      .eq("branch_id", body.branchId)
      .maybeSingle()

    if (connectionError || !connection?.encrypted_refresh_token) {
      return NextResponse.json({ synced: false, reason: "branch_not_connected" })
    }

    const refreshToken = getRefreshTokenFromRecord(connection)
    const persistedGoogleCalendarId = appointmentRow?.google_calendar_id ?? null
    const persistedGoogleEventId = appointmentRow?.google_event_id ?? null
    const effectiveGoogleCalendarId = body.googleCalendarId || persistedGoogleCalendarId || null
    const effectiveGoogleEventId = body.googleEventId || persistedGoogleEventId || null
    const targetCalendarId = effectiveGoogleCalendarId || access.branch.google_calendar_id
    if (!targetCalendarId) {
      return NextResponse.json({ synced: false, reason: "calendar_not_selected" })
    }

    if (body.action === "delete") {
      let googleEventWasAlreadyMissing = false

      if (effectiveGoogleCalendarId && effectiveGoogleEventId) {
        try {
          await deleteGoogleCalendarEventFromRefreshToken(
            refreshToken,
            effectiveGoogleCalendarId,
            effectiveGoogleEventId,
          )
        } catch (error) {
          if (isMissingGoogleEventError(error)) {
            googleEventWasAlreadyMissing = true
          } else {
            throw error
          }
        }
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

      return NextResponse.json({
        synced: true,
        googleCalendarId: null,
        googleEventId: null,
        reason: googleEventWasAlreadyMissing ? "google_event_missing" : undefined,
      })
    }

    if (!body.event) {
      return NextResponse.json({ error: "Falta el payload del evento para Google" }, { status: 400 })
    }

    if (effectiveGoogleCalendarId && effectiveGoogleEventId) {
      await updateGoogleCalendarEventFromRefreshToken(
        refreshToken,
        effectiveGoogleCalendarId,
        effectiveGoogleEventId,
        body.event,
      )
      return NextResponse.json({
        synced: true,
        googleCalendarId: effectiveGoogleCalendarId,
        googleEventId: effectiveGoogleEventId,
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
