import type { DentalConsultation } from "@/lib/types"
import { normalizeDentalOdontogram } from "@/lib/dental-odontogram"
import { getSupabaseClient } from "./client"

type DentalConsultationRow = {
  id: string
  clinic_id: string
  branch_id: string | null
  patient_id: string
  professional_name: string | null
  date: string
  type: string
  chief_complaint: string | null
  findings: string | null
  procedures: string | null
  recommendations: string | null
  notes: string | null
  odontogram: unknown
  created_at: string
}

function mapDentalConsultationRow(row: DentalConsultationRow): DentalConsultation {
  return {
    id: row.id,
    clinicId: row.clinic_id,
    branchId: row.branch_id ?? undefined,
    patientId: row.patient_id,
    professionalName: row.professional_name ?? undefined,
    date: row.date,
    type: row.type,
    chiefComplaint: row.chief_complaint ?? "",
    findings: row.findings ?? "",
    procedures: row.procedures ?? "",
    recommendations: row.recommendations ?? "",
    notes: row.notes ?? "",
    odontogram: normalizeDentalOdontogram(Array.isArray(row.odontogram) ? row.odontogram : []),
    createdAt: row.created_at.slice(0, 10),
  }
}

function mapDentalConsultationToInsert(
  consultation: Omit<DentalConsultation, "id" | "clinicId" | "createdAt">,
  clinicId: string,
) {
  return {
    clinic_id: clinicId,
    branch_id: consultation.branchId ?? null,
    patient_id: consultation.patientId,
    professional_name: consultation.professionalName ?? null,
    date: consultation.date,
    type: consultation.type,
    chief_complaint: consultation.chiefComplaint || null,
    findings: consultation.findings || null,
    procedures: consultation.procedures || null,
    recommendations: consultation.recommendations || null,
    notes: consultation.notes || null,
    odontogram: normalizeDentalOdontogram(consultation.odontogram),
  }
}

export async function fetchDentalConsultationsFromSupabase(clinicId: string): Promise<DentalConsultation[]> {
  const supabase = getSupabaseClient() as any
  const { data, error } = await supabase
    .from("dental_consultations")
    .select("*")
    .eq("clinic_id", clinicId)
    .order("date", { ascending: false })
    .order("created_at", { ascending: false })

  if (error) throw error
  return (data ?? []).map((row: DentalConsultationRow) => mapDentalConsultationRow(row))
}

export async function createDentalConsultationInSupabase(
  clinicId: string,
  consultation: Omit<DentalConsultation, "id" | "clinicId" | "createdAt">,
): Promise<DentalConsultation> {
  const supabase = getSupabaseClient() as any
  const { data, error } = await supabase
    .from("dental_consultations")
    .insert(mapDentalConsultationToInsert(consultation, clinicId))
    .select("*")
    .single()

  if (error || !data) throw error ?? new Error("No se pudo crear la consulta odontológica")
  return mapDentalConsultationRow(data as DentalConsultationRow)
}

export async function updateDentalConsultationInSupabase(id: string, data: Partial<DentalConsultation>): Promise<void> {
  const supabase = getSupabaseClient() as any
  const payload: Record<string, unknown> = {}

  if (data.branchId !== undefined) payload.branch_id = data.branchId || null
  if (data.patientId !== undefined) payload.patient_id = data.patientId
  if (data.professionalName !== undefined) payload.professional_name = data.professionalName || null
  if (data.date !== undefined) payload.date = data.date
  if (data.type !== undefined) payload.type = data.type
  if (data.chiefComplaint !== undefined) payload.chief_complaint = data.chiefComplaint || null
  if (data.findings !== undefined) payload.findings = data.findings || null
  if (data.procedures !== undefined) payload.procedures = data.procedures || null
  if (data.recommendations !== undefined) payload.recommendations = data.recommendations || null
  if (data.notes !== undefined) payload.notes = data.notes || null
  if (data.odontogram !== undefined) payload.odontogram = normalizeDentalOdontogram(data.odontogram)

  if (Object.keys(payload).length === 0) return

  const { error } = await supabase.from("dental_consultations").update(payload).eq("id", id)
  if (error) throw error
}

export async function deleteDentalConsultationInSupabase(id: string): Promise<void> {
  const supabase = getSupabaseClient() as any
  const { error } = await supabase.from("dental_consultations").delete().eq("id", id)
  if (error) throw error
}
