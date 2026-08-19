import { NextRequest, NextResponse } from "next/server"
import { getServiceRoleSupabaseClient } from "@/lib/supabase/server"

const normalizeCedula = (value: string) => value.replace(/\D/g, "")

export async function GET(_request: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  try {
    const { token } = await params
    const supabase = getServiceRoleSupabaseClient() as any
    const { data: session, error } = await supabase.from("group_therapy_sessions").select("name, description, professional_name, date, start_time, end_time, capacity, group_therapy_registrations(id)").eq("public_token", token).maybeSingle()
    if (error || !session) throw error ?? new Error("Clase no encontrada")
    return NextResponse.json({ session: { name: session.name, description: session.description ?? "", professionalName: session.professional_name ?? "", date: session.date, startTime: session.start_time.slice(0, 5), endTime: session.end_time.slice(0, 5), available: Math.max(0, session.capacity - (session.group_therapy_registrations?.length ?? 0)) } })
  } catch { return NextResponse.json({ error: "Este enlace no está disponible." }, { status: 404 }) }
}

export async function POST(request: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  try {
    const { token } = await params
    const body = await request.json().catch(() => null) as { cedula?: unknown } | null
    const cedula = normalizeCedula(typeof body?.cedula === "string" ? body.cedula : "")
    if (cedula.length < 6) return NextResponse.json({ error: "No se pudo completar la inscripción. Consultá con la clínica." })
    const supabase = getServiceRoleSupabaseClient() as any
    const { data: session, error } = await supabase.from("group_therapy_sessions").select("id, clinic_id, capacity, group_therapy_registrations(id)").eq("public_token", token).maybeSingle()
    if (error || !session) throw error ?? new Error("Clase no encontrada")
    if ((session.group_therapy_registrations?.length ?? 0) >= session.capacity) return NextResponse.json({ error: "Ya no quedan cupos disponibles." })
    const { data: patients, error: patientsError } = await supabase.from("patients").select("id, cedula").eq("clinic_id", session.clinic_id).eq("status", "activo")
    if (patientsError) throw patientsError
    const patient = (patients ?? []).find((item: { cedula?: string | null }) => normalizeCedula(item.cedula ?? "") === cedula)
    if (!patient) return NextResponse.json({ error: "No se pudo completar la inscripción. Consultá con la clínica." })
    const { error: registrationError } = await supabase.from("group_therapy_registrations").insert({ session_id: session.id, patient_id: patient.id })
    if (registrationError) {
      if (registrationError.code === "23505") return NextResponse.json({ message: "Tu cupo ya estaba reservado." })
      throw registrationError
    }
    return NextResponse.json({ message: "¡Tu cupo fue reservado!" })
  } catch { return NextResponse.json({ error: "No se pudo completar la inscripción. Consultá con la clínica." }) }
}
