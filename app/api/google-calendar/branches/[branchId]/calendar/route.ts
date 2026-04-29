import { NextRequest, NextResponse } from "next/server"
import { requireBranchAccess } from "@/lib/google-calendar-backend"
import { getRefreshTokenFromRecord, listGoogleCalendarsForRefreshToken } from "@/lib/google-calendar-server"
import { getServiceRoleSupabaseClient } from "@/lib/supabase/server"

export const runtime = "nodejs"

type CalendarBody = {
  calendarId?: string
}

export async function PUT(
  request: NextRequest,
  context: { params: Promise<{ branchId: string }> },
) {
  const { branchId } = await context.params

  try {
    await requireBranchAccess(request, branchId)
    const body = await request.json() as CalendarBody
    const calendarId = body.calendarId?.trim()
    if (!calendarId) {
      return NextResponse.json({ error: "Falta calendarId" }, { status: 400 })
    }

    const supabase = getServiceRoleSupabaseClient() as any
    const { data: connection, error } = await supabase
      .from("branch_google_connections")
      .select("encrypted_refresh_token")
      .eq("branch_id", branchId)
      .maybeSingle()

    if (error || !connection?.encrypted_refresh_token) {
      return NextResponse.json({ error: "La sucursal no tiene una cuenta Google conectada" }, { status: 404 })
    }

    const refreshToken = getRefreshTokenFromRecord(connection)
    const calendars = await listGoogleCalendarsForRefreshToken(refreshToken)
    const selectedCalendar = calendars.find((calendar) => calendar.id === calendarId)

    if (!selectedCalendar) {
      return NextResponse.json({ error: "Ese calendario no existe para la cuenta conectada" }, { status: 400 })
    }

    await supabase
      .from("clinic_branches")
      .update({
        google_calendar_connected: true,
        google_calendar_id: selectedCalendar.id,
        google_calendar_summary: selectedCalendar.summary,
      })
      .eq("id", branchId)

    return NextResponse.json({
      calendarId: selectedCalendar.id,
      calendarSummary: selectedCalendar.summary,
    })
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "No se pudo actualizar el calendario" },
      { status: 500 },
    )
  }
}
