import { NextRequest, NextResponse } from "next/server"
import { getGoogleCalendarPopupMessageSource } from "@/lib/google-calendar"

export const runtime = "nodejs"

function escapeForScript(value: string) {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/'/g, "\\'")
    .replace(/\r/g, "\\r")
    .replace(/\n/g, "\\n")
}

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code") ?? ""
  const error = request.nextUrl.searchParams.get("error") ?? ""
  const errorDescription = request.nextUrl.searchParams.get("error_description") ?? ""
  const state = request.nextUrl.searchParams.get("state") ?? ""
  const origin = request.nextUrl.origin

  const source = getGoogleCalendarPopupMessageSource()

  const html = `<!doctype html>
<html lang="es">
  <head>
    <meta charset="utf-8" />
    <title>Conectando Google Calendar</title>
  </head>
  <body>
    <script>
      (function () {
        var payload = {
          source: '${escapeForScript(source)}',
          code: '${escapeForScript(code)}',
          error: '${escapeForScript(error)}',
          errorDescription: '${escapeForScript(errorDescription)}',
          state: '${escapeForScript(state)}'
        };
        if (window.opener) {
          window.opener.postMessage(payload, '${escapeForScript(origin)}');
        }
        window.close();
      })();
    </script>
    <p>Puedes cerrar esta ventana.</p>
  </body>
</html>`

  return new NextResponse(html, {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
    },
  })
}
