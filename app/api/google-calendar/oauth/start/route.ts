import { NextRequest, NextResponse } from "next/server"
import { buildGoogleAuthorizationUrl } from "@/lib/google-calendar-server"

export const runtime = "nodejs"

export async function GET(request: NextRequest) {
  const state = request.nextUrl.searchParams.get("state")?.trim()
  if (!state) {
    return NextResponse.json({ error: "Falta state para iniciar Google OAuth" }, { status: 400 })
  }

  try {
    const url = buildGoogleAuthorizationUrl(request.nextUrl.origin, state)
    return NextResponse.redirect(url)
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "No se pudo iniciar Google OAuth" },
      { status: 500 },
    )
  }
}
