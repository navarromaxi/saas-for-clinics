import { NextRequest, NextResponse } from "next/server"
import { authorizedBot, BotConnectorError, readBotConnector } from "@/lib/bot-connector"
import { getServiceRoleSupabaseClient } from "@/lib/supabase/server"
import { botBooking } from "@/lib/bot-booking"
import { syncAppointmentToGoogle } from "@/lib/clinic-assistant-google"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"
const headers = { "Cache-Control": "private, no-store, max-age=0", Vary: "Authorization", "X-Content-Type-Options": "nosniff" }

export async function GET(request: NextRequest, context: { params: Promise<{ clinicId: string }> }) {
  if (!authorizedBot(request.headers.get("authorization"), process.env.BOT_CONNECTOR_SECRET)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401, headers })
  }
  try {
    const { clinicId } = await context.params
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(clinicId)) {
      return NextResponse.json({ error: "invalid_clinic_id" }, { status: 400, headers })
    }
    const query = request.nextUrl.searchParams
    if ([...query.keys()].some(key => key !== "phone") || query.getAll("phone").length > 1) {
      return NextResponse.json({ error: "invalid_query" }, { status: 400, headers })
    }
    const result = await readBotConnector(getServiceRoleSupabaseClient(), clinicId, query.get("phone") ?? undefined)
    return NextResponse.json(result, { headers })
  } catch (error) {
    if (error instanceof BotConnectorError) return NextResponse.json({ error: error.code }, { status: error.status, headers })
    return NextResponse.json({ error: "connector_unavailable" }, { status: 503, headers })
  }
}

// Agenda del bot (agendar, mover, cancelar, lista de espera). Solo si la clínica activó allow_booking; actúa sobre el celular verificado por WhatsApp.
export async function POST(request: NextRequest, context: { params: Promise<{ clinicId: string }> }) {
  if (!authorizedBot(request.headers.get("authorization"), process.env.BOT_CONNECTOR_SECRET)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401, headers })
  }
  try {
    const { clinicId } = await context.params
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(clinicId)) {
      return NextResponse.json({ error: "invalid_clinic_id" }, { status: 400, headers })
    }
    const raw = await request.text()
    if (raw.length > 4000) return NextResponse.json({ error: "invalid_request" }, { status: 413, headers })
    let body: unknown
    try { body = JSON.parse(raw) } catch { return NextResponse.json({ error: "invalid_request" }, { status: 400, headers }) }
    const db = getServiceRoleSupabaseClient()
    const settings = await db.from("clinic_bot_settings").select("enabled,allow_booking").eq("clinic_id", clinicId).maybeSingle()
    if (settings.error || (settings.data as any)?.enabled !== true || (settings.data as any)?.allow_booking !== true) {
      return NextResponse.json({ error: "booking_disabled" }, { status: 403, headers })
    }
    const result = await botBooking(db, clinicId, body, new Date(), { syncGoogle: (id, action) => syncAppointmentToGoogle(db, id, action) })
    return NextResponse.json(result, { headers })
  } catch (error) {
    if (error instanceof BotConnectorError) return NextResponse.json({ error: error.code }, { status: error.status, headers })
    console.error("bot_booking_failure", String((error as any)?.message ?? "error").slice(0, 80))
    return NextResponse.json({ error: "connector_unavailable" }, { status: 503, headers })
  }
}
