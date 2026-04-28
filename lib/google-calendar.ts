const GOOGLE_IDENTITY_SCRIPT = "https://accounts.google.com/gsi/client"
const GOOGLE_CALENDAR_SCOPE = "https://www.googleapis.com/auth/calendar"

const GOOGLE_CALENDAR_API_BASE = "https://www.googleapis.com/calendar/v3"

type GoogleTokenResponse = {
  access_token?: string
  expires_in?: number
  error?: string
  error_description?: string
}

type GoogleTokenClient = {
  requestAccessToken: (overrideConfig?: { prompt?: string }) => void
}

type GoogleIdentityServices = {
  accounts: {
    oauth2: {
      initTokenClient: (config: {
        client_id: string
        scope: string
        callback: (response: GoogleTokenResponse) => void
      }) => GoogleTokenClient
      revoke: (token: string, callback?: () => void) => void
    }
  }
}

declare global {
  interface Window {
    google?: GoogleIdentityServices
  }
}

export type GoogleCalendarListEntry = {
  id: string
  summary: string
  accessRole?: string
  primary?: boolean
}

export type GoogleCalendarEventInput = {
  summary: string
  description?: string
  start: {
    dateTime: string
    timeZone: string
  }
  end: {
    dateTime: string
    timeZone: string
  }
}

export type GoogleCalendarAccessToken = {
  accessToken: string
  expiresAt: number
}

export function getGoogleCalendarClientId() {
  return process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID?.trim() ?? ""
}

export function isGoogleCalendarConfigured() {
  return Boolean(getGoogleCalendarClientId())
}

function loadGoogleIdentityScript() {
  if (typeof window === "undefined") {
    return Promise.reject(new Error("Google Identity solo esta disponible en el navegador"))
  }

  if (window.google?.accounts?.oauth2) return Promise.resolve()

  return new Promise<void>((resolve, reject) => {
    const existingScript = document.querySelector<HTMLScriptElement>(`script[src="${GOOGLE_IDENTITY_SCRIPT}"]`)
    if (existingScript) {
      existingScript.addEventListener("load", () => resolve(), { once: true })
      existingScript.addEventListener("error", () => reject(new Error("No se pudo cargar Google Identity Services")), { once: true })
      return
    }

    const script = document.createElement("script")
    script.src = GOOGLE_IDENTITY_SCRIPT
    script.async = true
    script.defer = true
    script.onload = () => resolve()
    script.onerror = () => reject(new Error("No se pudo cargar Google Identity Services"))
    document.head.appendChild(script)
  })
}

export async function requestGoogleCalendarAccessToken(currentAccessToken?: string | null) {
  const clientId = getGoogleCalendarClientId()
  if (!clientId) {
    throw new Error("Falta configurar NEXT_PUBLIC_GOOGLE_CLIENT_ID")
  }

  await loadGoogleIdentityScript()

  return new Promise<GoogleCalendarAccessToken>((resolve, reject) => {
    const tokenClient = window.google?.accounts.oauth2.initTokenClient({
      client_id: clientId,
      scope: GOOGLE_CALENDAR_SCOPE,
      callback: (response) => {
        if (response.error || !response.access_token) {
          reject(new Error(response.error_description || response.error || "No se pudo obtener acceso a Google Calendar"))
          return
        }

        resolve({
          accessToken: response.access_token,
          expiresAt: Date.now() + Math.max((response.expires_in ?? 3600) - 60, 60) * 1000,
        })
      },
    })

    if (!tokenClient) {
      reject(new Error("No se pudo inicializar el cliente OAuth de Google"))
      return
    }

    tokenClient.requestAccessToken({ prompt: currentAccessToken ? "" : "consent" })
  })
}

export async function revokeGoogleCalendarAccess(accessToken: string) {
  if (typeof window === "undefined" || !window.google?.accounts?.oauth2 || !accessToken) return

  await new Promise<void>((resolve) => {
    window.google?.accounts.oauth2.revoke(accessToken, () => resolve())
  })
}

async function googleCalendarFetch<T>(accessToken: string, path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${GOOGLE_CALENDAR_API_BASE}${path}`, {
    ...init,
    headers: {
      "Authorization": `Bearer ${accessToken}`,
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
  })

  if (!response.ok) {
    const errorText = await response.text()
    throw new Error(errorText || "Google Calendar devolvio un error")
  }

  if (response.status === 204) {
    return undefined as T
  }

  return response.json() as Promise<T>
}

export async function listGoogleCalendars(accessToken: string) {
  const response = await googleCalendarFetch<{ items?: GoogleCalendarListEntry[] }>(
    accessToken,
    "/users/me/calendarList",
  )

  return (response.items ?? [])
    .filter((calendar) => calendar.accessRole !== "reader" && calendar.accessRole !== "freeBusyReader")
    .sort((a, b) => {
      if (a.primary && !b.primary) return -1
      if (!a.primary && b.primary) return 1
      return a.summary.localeCompare(b.summary)
    })
}

export async function createGoogleCalendarEvent(
  accessToken: string,
  calendarId: string,
  event: GoogleCalendarEventInput,
) {
  return googleCalendarFetch<{ id: string }>(
    accessToken,
    `/calendars/${encodeURIComponent(calendarId)}/events`,
    {
      method: "POST",
      body: JSON.stringify(event),
    },
  )
}

export async function updateGoogleCalendarEvent(
  accessToken: string,
  calendarId: string,
  eventId: string,
  event: GoogleCalendarEventInput,
) {
  return googleCalendarFetch<{ id: string }>(
    accessToken,
    `/calendars/${encodeURIComponent(calendarId)}/events/${encodeURIComponent(eventId)}`,
    {
      method: "PUT",
      body: JSON.stringify(event),
    },
  )
}

export async function deleteGoogleCalendarEvent(
  accessToken: string,
  calendarId: string,
  eventId: string,
) {
  await googleCalendarFetch<void>(
    accessToken,
    `/calendars/${encodeURIComponent(calendarId)}/events/${encodeURIComponent(eventId)}`,
    {
      method: "DELETE",
    },
  )
}
