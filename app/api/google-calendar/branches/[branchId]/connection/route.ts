import { NextRequest, NextResponse } from "next/server"
import { requireBranchAccess } from "@/lib/google-calendar-backend"
import {
  encryptRefreshToken,
  exchangeGoogleAuthorizationCode,
  getRefreshTokenFromRecord,
  listGoogleCalendarsForRefreshToken,
  revokeGoogleRefreshToken,
} from "@/lib/google-calendar-server"
import { getServiceRoleSupabaseClient } from "@/lib/supabase/server"

export const runtime = "nodejs"

type ConnectionBody = {
  code?: string
  redirectUri?: string
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ branchId: string }> },
) {
  const { branchId } = await context.params

  try {
    const access = await requireBranchAccess(request, branchId)
    const body = await request.json() as ConnectionBody
    const code = body.code?.trim()
    const redirectUri = body.redirectUri?.trim()

    if (!code || !redirectUri) {
      return NextResponse.json({ error: "Faltan codigo o redirectUri para conectar Google" }, { status: 400 })
    }

    const tokenPayload = await exchangeGoogleAuthorizationCode(code, redirectUri)
    const refreshToken = tokenPayload.refresh_token ?? ""
    const calendars = await listGoogleCalendarsForRefreshToken(refreshToken)
    const selectedCalendar = calendars[0]

    const supabase = getServiceRoleSupabaseClient() as any

    await supabase
      .from("branch_google_connections")
      .upsert({
        branch_id: branchId,
        clinic_id: access.clinicId,
        encrypted_refresh_token: encryptRefreshToken(refreshToken),
        scope: tokenPayload.scope ?? null,
        token_type: tokenPayload.token_type ?? null,
        refresh_token_expires_at: tokenPayload.refresh_token_expires_in
          ? new Date(Date.now() + tokenPayload.refresh_token_expires_in * 1000).toISOString()
          : null,
        created_by: access.userId,
      }, { onConflict: "branch_id" })

    await supabase
      .from("clinic_branches")
      .update({
        google_calendar_connected: true,
        google_calendar_id: selectedCalendar?.id ?? null,
        google_calendar_summary: selectedCalendar?.summary ?? null,
      })
      .eq("id", branchId)

    return NextResponse.json({
      connected: true,
      selectedCalendarId: selectedCalendar?.id ?? null,
      selectedCalendarSummary: selectedCalendar?.summary ?? null,
      calendars,
    })
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "No se pudo conectar Google Calendar" },
      { status: 500 },
    )
  }
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ branchId: string }> },
) {
  const { branchId } = await context.params

  try {
    await requireBranchAccess(request, branchId)

    const supabase = getServiceRoleSupabaseClient() as any
    const { data: connection } = await supabase
      .from("branch_google_connections")
      .select("encrypted_refresh_token")
      .eq("branch_id", branchId)
      .maybeSingle()

    if (connection?.encrypted_refresh_token) {
      const refreshToken = getRefreshTokenFromRecord(connection)
      await revokeGoogleRefreshToken(refreshToken)
    }

    await supabase.from("branch_google_connections").delete().eq("branch_id", branchId)
    await supabase
      .from("clinic_branches")
      .update({
        google_calendar_connected: false,
        google_calendar_id: null,
        google_calendar_summary: null,
      })
      .eq("id", branchId)

    await supabase
      .from("appointments")
      .update({
        google_calendar_id: null,
        google_event_id: null,
      })
      .eq("branch_id", branchId)

    return NextResponse.json({ connected: false })
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "No se pudo desconectar Google Calendar" },
      { status: 500 },
    )
  }
}
