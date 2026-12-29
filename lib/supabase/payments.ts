import type { Attachment, Payment } from "@/lib/types"
import { getSupabaseClient } from "./client"
import { deleteDocumentFromStorage, getSignedDocumentUrl, isStoragePath } from "./storage"

export type PaymentRow = {
  id: string
  clinic_id: string
  branch_id: string | null
  patient_id: string
  session_id: string | null
  payment_kind: Payment["paymentKind"] | null
  account_name: string | null
  package_sessions_total: number | null
  linked_session_ids: string[] | null
  dental_treatment_ids?: string[] | null
  amount: number | string
  method: Payment["method"]
  card_type: Payment["cardType"] | null
  card_brand: string | null
  status: Payment["status"]
  date: string
  description: string | null
  attachments: Attachment[] | null
}

async function resolvePaymentAttachments(rawAttachments: Attachment[] | null | undefined): Promise<Attachment[]> {
  if (!Array.isArray(rawAttachments)) return []

  return Promise.all(
    rawAttachments.map(async (attachment) => {
      const storagePath =
        attachment.storagePath ??
        (typeof attachment.url === "string" && isStoragePath(attachment.url) ? attachment.url : undefined)
      const url = storagePath ? await getSignedDocumentUrl(storagePath) : attachment.url

      return {
        ...attachment,
        url,
        storagePath,
      }
    }),
  )
}

export async function mapPaymentRow(row: PaymentRow, includeAttachments = true): Promise<Payment> {
  return {
    id: row.id,
    clinicId: row.clinic_id,
    branchId: row.branch_id ?? undefined,
    patientId: row.patient_id,
    sessionId: row.session_id ?? undefined,
    paymentKind: row.payment_kind ?? "individual",
    accountName: row.account_name ?? undefined,
    packageSessionsTotal: row.package_sessions_total ?? undefined,
    linkedSessionIds: row.linked_session_ids ?? [],
    dentalTreatmentIds: row.dental_treatment_ids ?? [],
    amount: Number(row.amount),
    method: row.method,
    cardType: row.card_type ?? undefined,
    cardBrand: row.card_brand ?? undefined,
    status: row.status,
    date: row.date,
    description: row.description ?? "",
    attachments: includeAttachments ? await resolvePaymentAttachments(row.attachments) : [],
  }
}

function isUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)
}

function normalizeSessionId(value: string | undefined): string | null {
  if (!value) return null
  const trimmed = value.trim()
  if (!trimmed) return null
  return isUuid(trimmed) ? trimmed : null
}



function serializeAttachments(attachments: Attachment[] | undefined): Attachment[] {
  return (attachments ?? []).map((attachment) => ({
    ...attachment,
    url: attachment.storagePath ?? attachment.url,
  }))
}

function mapPaymentToInsert(clinicId: string, payment: Omit<Payment, "id" | "clinicId">) {
  return {
    clinic_id: clinicId,
    branch_id: payment.branchId ?? null,
    patient_id: payment.patientId,
    session_id: normalizeSessionId(payment.sessionId),
    payment_kind: payment.paymentKind ?? "individual",
    account_name: payment.paymentKind === "cuponera" ? (payment.accountName ?? null) : null,
    package_sessions_total: payment.paymentKind === "cuponera" ? (payment.packageSessionsTotal ?? null) : null,
    linked_session_ids: payment.paymentKind === "cuponera" ? (payment.linkedSessionIds ?? []) : [],
    dental_treatment_ids: payment.dentalTreatmentIds ?? [],
    amount: payment.amount,
    method: payment.method,
    card_type: payment.method === "tarjeta" ? (payment.cardType ?? "otra") : null,
    card_brand: payment.method === "tarjeta" ? (payment.cardBrand ?? null) : null,
    status: payment.status,
    date: payment.date,
    description: payment.description ?? "",
    attachments: serializeAttachments(payment.attachments),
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
  return Promise.all((data ?? []).map((row: PaymentRow) => mapPaymentRow(row)))
}

export async function createPaymentInSupabase(
  clinicId: string,
  payment: Omit<Payment, "id" | "clinicId">,
  requestId?: string,
): Promise<Payment> {
  const supabase = getSupabaseClient() as any
  const { data, error } = await supabase
    .from("payments")
    .upsert({ ...mapPaymentToInsert(clinicId, payment), ...(requestId ? { id: requestId } : {}) })
    .select("*")
    .single()

  if (error || !data) throw error ?? new Error("No se pudo crear pago")
  return mapPaymentRow(data as PaymentRow)
}

export async function updatePaymentInSupabase(id: string, data: Partial<Payment>): Promise<void> {
  const supabase = getSupabaseClient() as any
  const payload: Record<string, unknown> = {}

  if (data.patientId !== undefined) payload.patient_id = data.patientId
  if (data.branchId !== undefined) payload.branch_id = data.branchId || null
  if (data.sessionId !== undefined) payload.session_id = normalizeSessionId(data.sessionId)
  if (data.paymentKind !== undefined) payload.payment_kind = data.paymentKind
  if (data.accountName !== undefined) payload.account_name = data.accountName || null
  if (data.packageSessionsTotal !== undefined) payload.package_sessions_total = data.packageSessionsTotal || null
  if (data.linkedSessionIds !== undefined) payload.linked_session_ids = data.linkedSessionIds
  if (data.dentalTreatmentIds !== undefined) payload.dental_treatment_ids = data.dentalTreatmentIds
  if (data.amount !== undefined) payload.amount = data.amount
  if (data.method !== undefined) payload.method = data.method
  if (data.cardType !== undefined) payload.card_type = data.cardType || null
  if (data.cardBrand !== undefined) payload.card_brand = data.cardBrand || null
  if (data.method !== undefined && data.method !== "tarjeta") payload.card_type = null
  if (data.method !== undefined && data.method !== "tarjeta") payload.card_brand = null
  if (data.paymentKind !== undefined && data.paymentKind !== "cuponera") payload.account_name = null
  if (data.paymentKind !== undefined && data.paymentKind !== "cuponera") payload.package_sessions_total = null
  if (data.paymentKind !== undefined && data.paymentKind !== "cuponera") payload.linked_session_ids = []
  if (data.status !== undefined) payload.status = data.status
  if (data.date !== undefined) payload.date = data.date
  if (data.description !== undefined) payload.description = data.description ?? ""
  if (data.attachments !== undefined) payload.attachments = serializeAttachments(data.attachments)

  if (Object.keys(payload).length === 0) return

  const { error } = await supabase.from("payments").update(payload).eq("id", id)

  if (error) throw error
}

export async function deletePaymentInSupabase(id: string): Promise<void> {
  const supabase = getSupabaseClient() as any
  const { data: existingPayment } = await supabase.from("payments").select("attachments").eq("id", id).maybeSingle()
  const attachments = Array.isArray(existingPayment?.attachments) ? existingPayment.attachments : []
  const { error } = await supabase.from("payments").delete().eq("id", id)
  if (error) throw error

  await Promise.all(
    attachments.map(async (attachment: Attachment) => {
      const storagePath =
        attachment.storagePath ??
        (typeof attachment.url === "string" && isStoragePath(attachment.url) ? attachment.url : undefined)
      if (!storagePath) return
      try {
        await deleteDocumentFromStorage(storagePath)
      } catch (storageError) {
        console.error("No se pudo eliminar comprobante del pago en Storage", storageError)
      }
    }),
  )
}
