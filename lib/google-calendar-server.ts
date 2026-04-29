import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto"

const GOOGLE_CALENDAR_SCOPE = "https://www.googleapis.com/auth/calendar"
const GOOGLE_OAUTH_TOKEN_URL = "https://oauth2.googleapis.com/token"
const GOOGLE_OAUTH_REVOKE_URL = "https://oauth2.googleapis.com/revoke"
const GOOGLE_CALENDAR_API_BASE = "https://www.googleapis.com/calendar/v3"

type GoogleTokenExchangeResponse = {
  access_token?: string
  expires_in?: number
  refresh_token?: string
  refresh_token_expires_in?: number
  scope?: string
  token_type?: string
  error?: string
  error_description?: string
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

function normalizeEventDateTime(value: string, timeZone?: string) {
  const normalized = value.trim()

  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/.test(normalized)) {
    return normalized
  }

  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2})?$/.test(normalized)) {
    const withSeconds = normalized.length === 16 ? `${normalized}:00` : normalized
    const date = new Date(withSeconds)
    if (!Number.isNaN(date.getTime())) {
      return date.toISOString()
    }
  }

  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}:\d{2}$/.test(normalized)) {
    const repaired = normalized.replace(/:\d{2}$/, "")
    const date = new Date(repaired)
    if (!Number.isNaN(date.getTime())) {
      return date.toISOString()
    }
  }

  throw new Error(`Fecha/hora invalida para Google Calendar: ${value}${timeZone ? ` (${timeZone})` : ""}`)
}

function normalizeGoogleEventInput(event: GoogleCalendarEventInput): GoogleCalendarEventInput {
  return {
    ...event,
    start: {
      ...event.start,
      dateTime: normalizeEventDateTime(event.start.dateTime, event.start.timeZone),
    },
    end: {
      ...event.end,
      dateTime: normalizeEventDateTime(event.end.dateTime, event.end.timeZone),
    },
  }
}

type GoogleConnectionRecord = {
  encrypted_refresh_token: string
}

function getGoogleOAuthEnv() {
  const clientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID?.trim()
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim()
  const encryptionSecret = process.env.GOOGLE_CONNECTION_SECRET?.trim()

  if (!clientId || !clientSecret || !encryptionSecret) {
    throw new Error("Faltan NEXT_PUBLIC_GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET o GOOGLE_CONNECTION_SECRET")
  }

  return { clientId, clientSecret, encryptionSecret }
}

function getEncryptionKey() {
  const { encryptionSecret } = getGoogleOAuthEnv()
  return createHash("sha256").update(encryptionSecret).digest()
}

export function getGoogleCalendarScope() {
  return GOOGLE_CALENDAR_SCOPE
}

export function encryptRefreshToken(value: string) {
  const key = getEncryptionKey()
  const iv = randomBytes(12)
  const cipher = createCipheriv("aes-256-gcm", key, iv)
  const encrypted = Buffer.concat([cipher.update(value, "utf8"), cipher.final()])
  const tag = cipher.getAuthTag()
  return `${iv.toString("base64")}.${tag.toString("base64")}.${encrypted.toString("base64")}`
}

export function decryptRefreshToken(value: string) {
  const key = getEncryptionKey()
  const [ivBase64, tagBase64, dataBase64] = value.split(".")
  if (!ivBase64 || !tagBase64 || !dataBase64) {
    throw new Error("Refresh token cifrado invalido")
  }

  const decipher = createDecipheriv("aes-256-gcm", key, Buffer.from(ivBase64, "base64"))
  decipher.setAuthTag(Buffer.from(tagBase64, "base64"))
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(dataBase64, "base64")),
    decipher.final(),
  ])
  return decrypted.toString("utf8")
}

function buildTokenRequestBody(params: Record<string, string>) {
  const body = new URLSearchParams()
  Object.entries(params).forEach(([key, value]) => body.set(key, value))
  return body
}

async function parseTokenResponse(response: Response) {
  const payload = await response.json() as GoogleTokenExchangeResponse
  if (!response.ok || payload.error) {
    throw new Error(payload.error_description || payload.error || "Google OAuth devolvio un error")
  }
  return payload
}

export async function exchangeGoogleAuthorizationCode(code: string, redirectUri: string) {
  const { clientId, clientSecret } = getGoogleOAuthEnv()

  const response = await fetch(GOOGLE_OAUTH_TOKEN_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: buildTokenRequestBody({
      code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: redirectUri,
      grant_type: "authorization_code",
    }),
  })

  const payload = await parseTokenResponse(response)
  if (!payload.refresh_token) {
    throw new Error("Google no devolvio refresh token. Vuelve a conectar la sucursal con consentimiento completo.")
  }

  return payload
}

export async function refreshGoogleAccessToken(refreshToken: string) {
  const { clientId, clientSecret } = getGoogleOAuthEnv()

  const response = await fetch(GOOGLE_OAUTH_TOKEN_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: buildTokenRequestBody({
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: refreshToken,
      grant_type: "refresh_token",
    }),
  })

  return parseTokenResponse(response)
}

export async function revokeGoogleRefreshToken(refreshToken: string) {
  await fetch(GOOGLE_OAUTH_REVOKE_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: buildTokenRequestBody({ token: refreshToken }),
  }).catch(() => undefined)
}

async function googleCalendarFetch<T>(accessToken: string, path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${GOOGLE_CALENDAR_API_BASE}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
  })

  if (!response.ok) {
    const errorText = await response.text()
    try {
      const parsed = JSON.parse(errorText) as {
        error?: {
          code?: number
          message?: string
          errors?: Array<{ reason?: string; message?: string }>
        }
      }
      const reason = parsed.error?.errors?.[0]?.reason
      const message = parsed.error?.errors?.[0]?.message || parsed.error?.message
      const requestContext = [
        init?.method ? `metodo=${init.method}` : "",
        path ? `path=${path}` : "",
        typeof init?.body === "string" ? `body=${init.body}` : "",
      ].filter(Boolean).join(" | ")
      throw new Error(
        [message, reason ? `(Google: ${reason})` : "", requestContext]
          .filter(Boolean)
          .join(" "),
      )
    } catch (parsingError) {
      if (parsingError instanceof Error && parsingError.message !== errorText) {
        throw parsingError
      }
      throw new Error(errorText || "Google Calendar devolvio un error")
    }
  }

  if (response.status === 204) {
    return undefined as T
  }

  return response.json() as Promise<T>
}

export async function listGoogleCalendarsForRefreshToken(refreshToken: string) {
  const token = await refreshGoogleAccessToken(refreshToken)
  const response = await googleCalendarFetch<{ items?: GoogleCalendarListEntry[] }>(
    token.access_token ?? "",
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

export async function createGoogleCalendarEventFromRefreshToken(
  refreshToken: string,
  calendarId: string,
  event: GoogleCalendarEventInput,
) {
  const token = await refreshGoogleAccessToken(refreshToken)
  const normalizedEvent = normalizeGoogleEventInput(event)
  return googleCalendarFetch<{ id: string }>(
    token.access_token ?? "",
    `/calendars/${encodeURIComponent(calendarId)}/events`,
    {
      method: "POST",
      body: JSON.stringify(normalizedEvent),
    },
  )
}

export async function updateGoogleCalendarEventFromRefreshToken(
  refreshToken: string,
  calendarId: string,
  eventId: string,
  event: GoogleCalendarEventInput,
) {
  const token = await refreshGoogleAccessToken(refreshToken)
  const normalizedEvent = normalizeGoogleEventInput(event)
  return googleCalendarFetch<{ id: string }>(
    token.access_token ?? "",
    `/calendars/${encodeURIComponent(calendarId)}/events/${encodeURIComponent(eventId)}`,
    {
      method: "PUT",
      body: JSON.stringify(normalizedEvent),
    },
  )
}

export async function deleteGoogleCalendarEventFromRefreshToken(
  refreshToken: string,
  calendarId: string,
  eventId: string,
) {
  const token = await refreshGoogleAccessToken(refreshToken)
  await googleCalendarFetch<void>(
    token.access_token ?? "",
    `/calendars/${encodeURIComponent(calendarId)}/events/${encodeURIComponent(eventId)}`,
    {
      method: "DELETE",
    },
  )
}

export function getGoogleOAuthRedirectUri(origin: string) {
  return `${origin.replace(/\/$/, "")}/api/google-calendar/oauth/callback`
}

export function buildGoogleAuthorizationUrl(origin: string, state: string) {
  const { clientId } = getGoogleOAuthEnv()
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: getGoogleOAuthRedirectUri(origin),
    response_type: "code",
    scope: GOOGLE_CALENDAR_SCOPE,
    access_type: "offline",
    include_granted_scopes: "true",
    prompt: "consent",
    state,
  })

  return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`
}

export function getRefreshTokenFromRecord(record: GoogleConnectionRecord) {
  return decryptRefreshToken(record.encrypted_refresh_token)
}
