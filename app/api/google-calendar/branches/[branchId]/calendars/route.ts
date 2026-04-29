import { NextRequest, NextResponse } from "next/server"
import { requireBranchAccess } from "@/lib/google-calendar-backend"
import { getRefreshTokenFromRecord, listGoogleCalendarsForRefreshToken } from "@/lib/google-calendar-server"
import { getServiceRoleSupabaseClient } from "@/lib/supabase/server"

export const runtime = "nodejs"

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ branchId: string }> },
) {
  const { branchId } = await context.params

  try {
    await requireBranchAccess(request, branchId)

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
    return NextResponse.json({ calendars })
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "No se pudieron cargar los calendarios" },
      { status: 500 },
    )
  }
}
