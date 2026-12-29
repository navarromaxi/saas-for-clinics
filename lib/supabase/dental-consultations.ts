import type {
  DentalConsultation,
  DentalConsultationPaymentSummary,
  DentalConsultationSupplyUsage,
  DentalConsultationTreatment,
} from "@/lib/types"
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
  treatment: unknown
  payment_summary: unknown
  supplies_used: unknown
  created_at: string
}

function normalizeConsultationTreatment(value: unknown): DentalConsultationTreatment | undefined {
  if (!value || typeof value !== "object") return undefined

  const record = value as Record<string, unknown>
  const planName = typeof record.planName === "string" ? record.planName.trim() : ""
  const amount = typeof record.amount === "number" ? record.amount : Number(record.amount ?? 0)
  const rawStatus = typeof record.status === "string" ? record.status : "presupuestado"
  const status = rawStatus === "cancelado" ? "cancelado" : "presupuestado"

  if (!planName || !Number.isFinite(amount) || amount <= 0) return undefined

  return {
    linkedTreatmentId: typeof record.linkedTreatmentId === "string" ? record.linkedTreatmentId : undefined,
    planId: typeof record.planId === "string" ? record.planId : undefined,
    planName,
    tooth: typeof record.tooth === "string" && record.tooth.trim() ? record.tooth.trim() : undefined,
    amount,
    notes: typeof record.notes === "string" && record.notes.trim() ? record.notes.trim() : undefined,
    status: status as DentalConsultationTreatment["status"],
  }
}

function normalizePaymentSummary(value: unknown): DentalConsultationPaymentSummary | undefined {
  if (!value || typeof value !== "object") return undefined

  const record = value as Record<string, unknown>
  const chargedAmount = typeof record.chargedAmount === "number" ? record.chargedAmount : Number(record.chargedAmount ?? 0)
  const pendingAmount = typeof record.pendingAmount === "number" ? record.pendingAmount : Number(record.pendingAmount ?? 0)

  if (!Number.isFinite(chargedAmount) || !Number.isFinite(pendingAmount)) return undefined

  return {
    chargedAmount,
    pendingAmount,
    paidPaymentId: typeof record.paidPaymentId === "string" ? record.paidPaymentId : undefined,
    pendingPaymentId: typeof record.pendingPaymentId === "string" ? record.pendingPaymentId : undefined,
  }
}

function normalizeSuppliesUsed(value: unknown): DentalConsultationSupplyUsage[] {
  if (!Array.isArray(value)) return []
  const normalized: DentalConsultationSupplyUsage[] = []

  for (const item of value) {
    if (!item || typeof item !== "object") continue
    const record = item as Record<string, unknown>
    const supplyId = typeof record.supplyId === "string" ? record.supplyId : ""
    const supplyName = typeof record.supplyName === "string" ? record.supplyName : ""
    const quantity = typeof record.quantity === "number" ? record.quantity : Number(record.quantity ?? 0)
    const unit = typeof record.unit === "string" ? record.unit : "unidad"
    const notes = typeof record.notes === "string" ? record.notes : undefined

    if (!supplyId || !supplyName || !Number.isFinite(quantity) || quantity <= 0) continue

    normalized.push({
      supplyId,
      supplyName,
      quantity,
      unit: unit as DentalConsultationSupplyUsage["unit"],
      notes,
    })
  }

  return normalized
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
    treatment: normalizeConsultationTreatment(row.treatment),
    paymentSummary: normalizePaymentSummary(row.payment_summary),
    suppliesUsed: normalizeSuppliesUsed(row.supplies_used),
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
    treatment: consultation.treatment ?? null,
    payment_summary: consultation.paymentSummary ?? null,
    supplies_used: consultation.suppliesUsed ?? [],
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
  requestId?: string,
): Promise<DentalConsultation> {
  const supabase = getSupabaseClient() as any
  const { data, error } = await supabase
    .from("dental_consultations")
    .upsert({ ...mapDentalConsultationToInsert(consultation, clinicId), ...(requestId ? { id: requestId } : {}) })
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
  if (data.treatment !== undefined) payload.treatment = data.treatment ?? null
  if (data.paymentSummary !== undefined) payload.payment_summary = data.paymentSummary ?? null
  if (data.suppliesUsed !== undefined) payload.supplies_used = data.suppliesUsed

  if (Object.keys(payload).length === 0) return

  const { error } = await supabase.from("dental_consultations").update(payload).eq("id", id)
  if (error) throw error
}

export async function deleteDentalConsultationInSupabase(id: string): Promise<void> {
  const supabase = getSupabaseClient() as any
  const { error } = await supabase.from("dental_consultations").delete().eq("id", id)
  if (error) throw error
}
