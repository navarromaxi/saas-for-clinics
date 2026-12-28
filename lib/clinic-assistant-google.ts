// Sincroniza con Google Calendar los turnos que crea o cambia el asistente (mismo formato que la Agenda).
// Nunca lanza error: si la sucursal no tiene Google conectado o falla, el turno igual queda guardado en el sistema.
import type { SupabaseClient } from "@supabase/supabase-js"
import { createGoogleCalendarEventFromRefreshToken, deleteGoogleCalendarEventFromRefreshToken, getRefreshTokenFromRecord, updateGoogleCalendarEventFromRefreshToken } from "@/lib/google-calendar-server"

const TIMEZONE = "America/Montevideo"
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
      await updateGoogleCalendarEventFromRefreshToken(refreshToken, ap.google_calendar_id, ap.google_event_id, event)
      return "synced"
    }
    const created = await createGoogleCalendarEventFromRefreshToken(refreshToken, calendarId, event)
    await db.from("appointments").update({ google_calendar_id: calendarId, google_event_id: created.id }).eq("id", appointmentId)
    return "synced"
  } catch (e: any) {
    // Causa corta y sin datos de pacientes (se corta antes del detalle de la petición).
    const cause = String(e?.message ?? "error").split(" | ")[0].replace(/\s+/g, " ").slice(0, 140)
    console.error("clinic_assistant_google_sync", cause)
    return `failed: ${cause}`
  }
}
