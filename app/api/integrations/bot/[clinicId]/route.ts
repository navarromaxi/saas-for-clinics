import { NextRequest, NextResponse } from "next/server"
import { authorizedBot, BotConnectorError, readBotConnector } from "@/lib/bot-connector"
import { getServiceRoleSupabaseClient } from "@/lib/supabase/server"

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
