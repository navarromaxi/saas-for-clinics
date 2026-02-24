import type { Payment } from "@/lib/types"
import { getSupabaseClient } from "./client"

type PaymentRow = {
  id: string
  clinic_id: string
  patient_id: string
  session_id: string | null
  amount: number | string
  method: Payment["method"]
  status: Payment["status"]
  date: string
  description: string
}

function mapPaymentRow(row: PaymentRow): Payment {
  return {
    id: row.id,
    clinicId: row.clinic_id,
    patientId: row.patient_id,
    sessionId: row.session_id ?? undefined,
    amount: Number(row.amount),
    method: row.method,
    status: row.status,
    date: row.date,
    description: row.description,
  }
}

function mapPaymentToInsert(clinicId: string, payment: Omit<Payment, "id" | "clinicId">) {
  return {
    clinic_id: clinicId,
    patient_id: payment.patientId,
    session_id: payment.sessionId ?? null,
    amount: payment.amount,
    method: payment.method,
    status: payment.status,
    date: payment.date,
    description: payment.description,
  }
}

export async function fetchPaymentsFromSupabase(clinicId: string): Promise<Payment[]> {
  const supabase = getSupabaseClient() as any
  const { data, error } = await supabase
    .from("payments")
    .select("*")
    .eq("clinic_id", clinicId)
    .order("date", { ascending: false })

  if (error) throw error
  return (data ?? []).map((row: PaymentRow) => mapPaymentRow(row))
}

export async function createPaymentInSupabase(
  clinicId: string,
  payment: Omit<Payment, "id" | "clinicId">,
): Promise<Payment> {
  const supabase = getSupabaseClient() as any
  const { data, error } = await supabase
    .from("payments")
    .insert(mapPaymentToInsert(clinicId, payment))
    .select("*")
    .single()

  if (error || !data) throw error ?? new Error("No se pudo crear pago")
  return mapPaymentRow(data as PaymentRow)
}

export async function updatePaymentInSupabase(id: string, data: Partial<Payment>): Promise<void> {
  const supabase = getSupabaseClient() as any
  const payload: Record<string, unknown> = {}

  if (data.patientId !== undefined) payload.patient_id = data.patientId
  if (data.sessionId !== undefined) payload.session_id = data.sessionId || null
  if (data.amount !== undefined) payload.amount = data.amount
  if (data.method !== undefined) payload.method = data.method
  if (data.status !== undefined) payload.status = data.status
  if (data.date !== undefined) payload.date = data.date
  if (data.description !== undefined) payload.description = data.description

  if (Object.keys(payload).length === 0) return

  const { error } = await supabase.from("payments").update(payload).eq("id", id)
  if (error) throw error
}

export async function deletePaymentInSupabase(id: string): Promise<void> {
  const supabase = getSupabaseClient() as any
  const { error } = await supabase.from("payments").delete().eq("id", id)
  if (error) throw error
}

