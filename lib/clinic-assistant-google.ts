// Sincroniza con Google Calendar los turnos que crea o cambia el asistente (mismo formato que la Agenda).
// Nunca lanza error: si la sucursal no tiene Google conectado o falla, el turno igual queda guardado en el sistema.
import type { SupabaseClient } from "@supabase/supabase-js"
import { createGoogleCalendarEventFromRefreshToken, deleteGoogleCalendarEventFromRefreshToken, getRefreshTokenFromRecord, updateGoogleCalendarEventFromRefreshToken } from "@/lib/google-calendar-server"

const TIMEZONE = "America/Montevideo"
// Traduce la causa técnica a algo que el equipo de la clínica pueda resolver solo.
export function explainGoogleCause(raw: string): string {
  const c = raw.toLowerCase()
  if (c.includes("invalid_grant") || c.includes("token has been expired") || c.includes("revoked")) return "la conexión con Google venció o fue revocada: reconectá la sucursal en Configuración"
  if (c.includes("refresh token cifrado") || c.includes("unable to authenticate") || c.includes("unsupported state")) return "la conexión guardada de Google no se pudo leer: reconectá la sucursal en Configuración"
  if (c.includes("faltan next_public_google") || c.includes("google_client_secret") || c.includes("google_connection_secret")) return "faltan variables de Google en el servidor (GOOGLE_CLIENT_SECRET / GOOGLE_CONNECTION_SECRET)"
  if (c.includes("notfound") || c.includes("not found")) return "no se encontró el calendario elegido: volvé a elegirlo en Configuración"
  if (c.includes("forbidden") || c.includes("insufficient") || c.includes("writer access") || c.includes("(google: 403")) return "la cuenta de Google conectada no tiene permiso de edición sobre ese calendario"
  if (c.includes("ratelimit") || c.includes("quota")) return "Google limitó temporalmente las solicitudes: reintentá en unos minutos"
  return raw
}
const at = (date: string, time: string) => `${date}T${String(time).slice(0, 5)}:00`

export async function syncAppointmentToGoogle(db: SupabaseClient, appointmentId: string, action: "upsert" | "delete"): Promise<string> {
  try {
    const { data: ap } = await db.from("appointments").select("*").eq("id", appointmentId).maybeSingle()
    if (!ap || !ap.branch_id) return "no_branch"
    const [{ data: branch }, { data: conn }] = await Promise.all([
      db.from("clinic_branches").select("name, google_calendar_id").eq("id", ap.branch_id).maybeSingle(),
      db.from("branch_google_connections").select("encrypted_refresh_token").eq("branch_id", ap.branch_id).maybeSingle(),
    ])
    if (!conn?.encrypted_refresh_token) return "branch_not_connected"
    const refreshToken = getRefreshTokenFromRecord(conn as any)
    const calendarId = ap.google_calendar_id || branch?.google_calendar_id
    if (!calendarId) return "calendar_not_selected"
    if (action === "delete") {
      if (ap.google_calendar_id && ap.google_event_id) {
        try { await deleteGoogleCalendarEventFromRefreshToken(refreshToken, ap.google_calendar_id, ap.google_event_id) } catch { /* ya no existía en Google */ }
        await db.from("appointments").update({ google_calendar_id: null, google_event_id: null }).eq("id", appointmentId)
      }
      return "deleted"
    }
    let name = [ap.requester_first_name, ap.requester_last_name].filter(Boolean).join(" ").trim()
    if (ap.patient_id) {
      const { data: p } = await db.from("patients").select("first_name, last_name").eq("id", ap.patient_id).maybeSingle()
      if (p) name = `${p.first_name} ${p.last_name}`.trim()
    }
    const details = [ap.professional_name ? `Profesional: ${ap.professional_name}` : "", branch?.name ? `Sucursal: ${branch.name}` : "", ap.status !== "programado" ? `Estado: ${ap.status}` : "", ap.notes ? `Notas: ${ap.notes}` : ""].filter(Boolean)
    const event = { summary: name ? `${name} - ${ap.type}` : String(ap.type), description: details.join("\n"), start: { dateTime: at(ap.date, ap.start_time), timeZone: TIMEZONE }, end: { dateTime: at(ap.date, ap.end_time), timeZone: TIMEZONE } }
    if (ap.google_calendar_id && ap.google_event_id) {
      try {
        await updateGoogleCalendarEventFromRefreshToken(refreshToken, ap.google_calendar_id, ap.google_event_id, event)
        return "synced"
      } catch (e: any) {
        // Si el evento fue borrado en Google, se vuelve a crear en lugar de fallar.
        if (!/\(Google: (deleted|notFound)\)/.test(String(e?.message ?? ""))) throw e
        const recreated = await createGoogleCalendarEventFromRefreshToken(refreshToken, ap.google_calendar_id, event)
        await db.from("appointments").update({ google_event_id: recreated.id }).eq("id", appointmentId)
        return "synced"
      }
    }
    const created = await createGoogleCalendarEventFromRefreshToken(refreshToken, calendarId, event)
    await db.from("appointments").update({ google_calendar_id: calendarId, google_event_id: created.id }).eq("id", appointmentId)
    return "synced"
  } catch (e: any) {
    // Causa corta y sin datos de pacientes (se corta antes del detalle de la petición).
    const cause = explainGoogleCause(String(e?.message ?? "error").split(" | ")[0].replace(/\s+/g, " ")).slice(0, 200)
    console.error("clinic_assistant_google_sync", cause)
    return `failed: ${cause}`
  }
}
