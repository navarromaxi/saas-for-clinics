import { NextRequest, NextResponse } from "next/server"
import { getServiceRoleSupabaseClient } from "@/lib/supabase/server"
import { purgeVoiceAudio } from "@/lib/clinic-voice-notes"

export const dynamic = "force-dynamic"

type Appointment = { id: string; clinic_id: string; patient_id: string; date: string; start_time: string; type: string }
type Patient = { id: string; first_name: string; email: string | null }
type Clinic = { id: string; name: string }

function appointmentDateTime(appointment: Appointment) {
  return new Date(`${appointment.date}T${appointment.start_time.length === 5 ? `${appointment.start_time}:00` : appointment.start_time}-03:00`)
}

function formatAppointment(appointment: Appointment) {
  return new Intl.DateTimeFormat("es-UY", { timeZone: "America/Montevideo", weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit", hour12: false }).format(appointmentDateTime(appointment))
}

export async function GET(request: NextRequest) {
  if (!process.env.CRON_SECRET || request.headers.get("authorization") !== `Bearer ${process.env.CRON_SECRET}`) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  // Limpieza diaria: borra los audios de notas de voz con más de 30 días (el texto de la nota se conserva).
  try { await purgeVoiceAudio(getServiceRoleSupabaseClient() as any) } catch (e) { console.error("voice_purge_failure") }
  const apiKey = process.env.RESEND_API_KEY
  const from = process.env.EMAIL_FROM
  if (!apiKey || !from) return NextResponse.json({ error: "Email is not configured" }, { status: 500 })
  try {
    const supabase = getServiceRoleSupabaseClient() as any
    const now = new Date()
    const limit = new Date(now.getTime() + 36 * 60 * 60 * 1000)
    const fromDate = now.toLocaleDateString("en-CA", { timeZone: "America/Montevideo" })
    const toDate = limit.toLocaleDateString("en-CA", { timeZone: "America/Montevideo" })
    const { data: appointments, error } = await supabase.from("appointments").select("id, clinic_id, patient_id, date, start_time, type").gte("date", fromDate).lte("date", toDate).in("status", ["programado", "pendiente_confirmacion"])
    if (error) throw error
    const candidates = ((appointments ?? []) as Appointment[]).filter((appointment) => { const startsAt = appointmentDateTime(appointment); return startsAt > now && startsAt <= limit })
    if (!candidates.length) return NextResponse.json({ processed: 0, sent: 0, skipped: 0 })
    const ids = candidates.map((appointment) => appointment.id)
    const patientIds = [...new Set(candidates.map((appointment) => appointment.patient_id))]
    const clinicIds = [...new Set(candidates.map((appointment) => appointment.clinic_id))]
    const [{ data: patients }, { data: clinics }, { data: reminders, error: remindersError }] = await Promise.all([
      supabase.from("patients").select("id, first_name, email").in("id", patientIds),
      supabase.from("clinics").select("id, name").in("id", clinicIds),
      supabase.from("appointment_email_reminders").select("appointment_id").in("appointment_id", ids),
    ])
    if (remindersError) throw remindersError
    const patientsById = new Map(((patients ?? []) as Patient[]).map((patient) => [patient.id, patient]))
    const clinicsById = new Map(((clinics ?? []) as Clinic[]).map((clinic) => [clinic.id, clinic]))
    const sentIds = new Set((reminders ?? []).map((reminder: { appointment_id: string }) => reminder.appointment_id))
    let sent = 0; let skipped = 0
    for (const appointment of candidates) {
      const patient = patientsById.get(appointment.patient_id); const clinic = clinicsById.get(appointment.clinic_id)
      if (sentIds.has(appointment.id) || !patient?.email || !clinic) { skipped += 1; continue }
      const response = await fetch("https://api.resend.com/emails", { method: "POST", headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" }, body: JSON.stringify({ from, to: [patient.email], subject: `Recordatorio de turno · ${clinic.name}`, html: `<main style="font-family:Arial,sans-serif;background:#f1f5f9;padding:32px 16px;color:#0f172a"><section style="max-width:560px;margin:0 auto;background:#fff;border-radius:24px;padding:32px"><p style="margin:0 0 10px;color:#0f766e;font-size:12px;font-weight:700;letter-spacing:1.5px">RECORDATORIO DE TURNO</p><h1 style="margin:0 0 18px;font-size:26px">Hola${patient.first_name ? ` ${patient.first_name}` : ""}</h1><p>Te recordamos que tenés un turno en <strong>${clinic.name}</strong>.</p><p style="padding:16px;border-radius:14px;background:#f0fdfa"><strong>${appointment.type || "Atención"}</strong><br>${formatAppointment(appointment)} hs.</p><p>Si necesitás reprogramarlo o cancelarlo, comunicate con la clínica con anticipación.</p></section></main>` }) })
      if (!response.ok) { console.error("Appointment reminder failed", await response.text()); continue }
      const { error: insertError } = await supabase.from("appointment_email_reminders").insert({ appointment_id: appointment.id, reminder_type: "upcoming_appointment" })
      if (insertError) console.error("Reminder email sent but could not be registered", insertError); else sent += 1
    }
    return NextResponse.json({ processed: candidates.length, sent, skipped })
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Could not send appointment reminders" }, { status: 500 })
  }
}
