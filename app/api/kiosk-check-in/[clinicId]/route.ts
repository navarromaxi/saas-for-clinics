import { NextRequest, NextResponse } from "next/server"
import { getServiceRoleSupabaseClient } from "@/lib/supabase/server"

const normalizeCedula = (value: string) => value.replace(/\D/g, "")

export async function GET(_request: NextRequest, { params }: { params: Promise<{ clinicId: string }> }) {
  const { clinicId } = await params
  const supabase = getServiceRoleSupabaseClient() as any
  const { data } = await supabase.from("clinics").select("name, logo_url").eq("id", clinicId).maybeSingle()
  return NextResponse.json({ name: data?.name ?? "", logoUrl: data?.logo_url ?? null })
}

export async function POST(request: NextRequest, { params }: { params: Promise<{ clinicId: string }> }) {
  try {
    const { clinicId } = await params
    const body = await request.json().catch(() => null) as { cedula?: unknown } | null
    const cedula = normalizeCedula(typeof body?.cedula === "string" ? body.cedula : "")
    if (cedula.length < 6 || cedula.length > 12) {
      return NextResponse.json({ error: "No se pudo registrar la llegada. Consultá en recepción." }, { status: 400 })
    }

    const supabase = getServiceRoleSupabaseClient() as any
    const { data: patients, error: patientError } = await supabase
      .from("patients").select("id, cedula").eq("clinic_id", clinicId).eq("status", "activo")
    if (patientError) throw patientError
    const patient = (patients ?? []).find((item: { cedula?: string | null }) => normalizeCedula(item.cedula ?? "") === cedula)
    if (!patient) return NextResponse.json({ error: "No se pudo registrar la llegada. Consultá en recepción." })

    const duplicateThreshold = new Date(Date.now() - 2 * 60 * 1000).toISOString()
    const { data: recent, error: recentError } = await supabase
      .from("patient_check_ins").select("id").eq("clinic_id", clinicId).eq("patient_id", patient.id).gte("checked_in_at", duplicateThreshold).limit(1)
    if (recentError) throw recentError
    if (!(recent ?? []).length) {
      const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/Montevideo" })
      const { data: appointment } = await supabase
        .from("appointments").select("id").eq("clinic_id", clinicId).eq("patient_id", patient.id).eq("date", today).in("status", ["programado", "pendiente_confirmacion"]).order("start_time").limit(1).maybeSingle()
      const { error: insertError } = await supabase.from("patient_check_ins").insert({ clinic_id: clinicId, patient_id: patient.id, appointment_id: appointment?.id ?? null })
      if (insertError) throw insertError
    }
    return NextResponse.json({ message: "¡Bienvenido/a! Tu llegada fue registrada." })
  } catch {
    return NextResponse.json({ error: "No se pudo registrar la llegada. Consultá en recepción." }, { status: 400 })
  }
}
