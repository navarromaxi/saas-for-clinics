const GOOGLE_CALENDAR_OAUTH_POPUP_MESSAGE = "kinesioapp-google-calendar-oauth"

export type GoogleCalendarListEntry = {
  id: string
  summary: string
  accessRole?: string
  primary?: boolean
}

type GoogleCalendarPopupMessage = {
  source: string
  code?: string
  error?: string
  errorDescription?: string
  state?: string
}

export function getGoogleCalendarClientId() {
  return process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID?.trim() ?? ""
}

export function isGoogleCalendarConfigured() {
  return Boolean(getGoogleCalendarClientId())
}

export function getGoogleCalendarPopupMessageSource() {
  return GOOGLE_CALENDAR_OAUTH_POPUP_MESSAGE
}

export async function requestGoogleCalendarAuthorizationCode(branchId: string) {
  if (typeof window === "undefined") {
    throw new Error("Google Calendar solo puede conectarse desde el navegador")
  }

  const state = window.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`
  const popupUrl = `/api/google-calendar/oauth/start?branchId=${encodeURIComponent(branchId)}&state=${encodeURIComponent(state)}`

  return new Promise<{ code: string; redirectUri: string }>((resolve, reject) => {
    const popup = window.open(
      popupUrl,
      "google-calendar-oauth",
      "popup=yes,width=520,height=700,resizable=yes,scrollbars=yes",
    )

    if (!popup) {
      reject(new Error("No se pudo abrir la ventana de Google. Revisa el bloqueador de popups."))
      return
    }

    let settled = false

    const cleanup = () => {
      settled = true
      window.removeEventListener("message", handleMessage)
      window.clearTimeout(abortTimer)
    }

    const handleMessage = (event: MessageEvent<GoogleCalendarPopupMessage>) => {
      if (event.origin !== window.location.origin) return
      const payload = event.data
      if (!payload || payload.source !== GOOGLE_CALENDAR_OAUTH_POPUP_MESSAGE) return
      if (payload.state !== state) return

      cleanup()

      if (payload.error) {
        reject(new Error(payload.errorDescription || payload.error))
        return
      }

      if (!payload.code) {
        reject(new Error("Google no devolvio el codigo de autorizacion"))
        return
      }

      resolve({
        code: payload.code,
        redirectUri: `${window.location.origin}/api/google-calendar/oauth/callback`,
      })
    }

    const abortTimer = window.setTimeout(() => {
      if (settled) return
      cleanup()
      reject(new Error("Google no termino la autorizacion a tiempo. Si cerraste la ventana, vuelve a intentarlo."))
    }, 180000)

    window.addEventListener("message", handleMessage)
  })
}
