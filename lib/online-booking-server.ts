import { getServiceRoleSupabaseClient } from "@/lib/supabase/server"
import { getOnlineBookingSlug } from "@/lib/online-booking-slug"
import type { Appointment, Attachment, Branch, Clinic } from "@/lib/types"

type PublicBranchRow = {
  id: string
  clinic_id: string
  name: string
  online_booking_slug?: string | null
  is_active: boolean
  is_primary: boolean
  schedule: Branch["schedule"]
  online_booking_enabled?: boolean | null
  online_booking_deposit_amount?: number | null
  online_booking_slot_interval_minutes?: number | null
  online_booking_capacity?: number | null
  online_booking_terms?: string | null
  clinics:
    | {
        id: string
        name: string
        subscription_plan?: Clinic["subscriptionPlan"] | null
      }
    | {
        id: string
        name: string
        subscription_plan?: Clinic["subscriptionPlan"] | null
      }[]
    | null
}

function mapPublicBranchRow(row: PublicBranchRow): Branch & { clinicName: string; clinicSubscriptionPlan: Clinic["subscriptionPlan"] } {
  const clinicInfo = Array.isArray(row.clinics) ? row.clinics[0] : row.clinics

  return {
    id: row.id,
    clinicId: row.clinic_id,
    clinicName: clinicInfo?.name ?? "ForClinics",
    clinicSubscriptionPlan: clinicInfo?.subscription_plan === "basic" ? "basic" : "premium",
    name: row.name,
    onlineBookingSlug: row.online_booking_slug ?? undefined,
    isActive: row.is_active,
    isPrimary: row.is_primary,
    schedule: row.schedule,
    onlineBookingEnabled: row.online_booking_enabled ?? undefined,
    onlineBookingDepositAmount: row.online_booking_deposit_amount != null ? Number(row.online_booking_deposit_amount) : undefined,
    onlineBookingSlotIntervalMinutes: row.online_booking_slot_interval_minutes != null ? Number(row.online_booking_slot_interval_minutes) : undefined,
    onlineBookingCapacity: row.online_booking_capacity != null ? Number(row.online_booking_capacity) : undefined,
    onlineBookingTerms: row.online_booking_terms ?? undefined,
  }
}

export async function getPublicBookableBranch(branchId: string) {
  const supabase = getServiceRoleSupabaseClient() as any
  const { data, error } = await supabase
    .from("clinic_branches")
    .select(`
      *,
      clinics(id, name, subscription_plan)
    `)
    .eq("id", branchId)
    .single()

  if (error || !data) {
    throw error ?? new Error("No se encontro la sucursal")
  }

  const branch = mapPublicBranchRow(data as PublicBranchRow)

  if (!branch.isActive) {
    throw new Error("La sucursal no esta activa")
  }

  if (branch.clinicSubscriptionPlan !== "premium") {
    throw new Error("La clinica no tiene habilitadas las reservas online")
  }

  if (!branch.onlineBookingEnabled) {
    throw new Error("Las reservas online no estan activas en esta sucursal")
  }

  return branch
}

export async function getPublicBookableBranchByPath(pathValue: string) {
  const normalizedPath = pathValue.trim()
  if (!normalizedPath) {
    throw new Error("No se encontro la sucursal")
  }

  const looksLikeUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(normalizedPath)

  if (looksLikeUuid) {
    try {
      return await getPublicBookableBranch(normalizedPath)
    } catch (error) {
      const message = error instanceof Error ? error.message : ""
      if (!message.toLowerCase().includes("no se encontro")) {
        throw error
      }
    }
  }

  const supabase = getServiceRoleSupabaseClient() as any
  const { data, error } = await supabase
    .from("clinic_branches")
    .select(`
      *,
      clinics(id, name, subscription_plan)
    `)

  if (error) throw error

  const branches = (data ?? []).map((row: PublicBranchRow) => mapPublicBranchRow(row))
  const branch = branches.find((item: ReturnType<typeof mapPublicBranchRow>) => getOnlineBookingSlug(item) === normalizedPath)

  if (!branch) {
    throw new Error("No se encontro la sucursal")
  }

  if (!branch.isActive) {
    throw new Error("La sucursal no esta activa")
  }

  if (branch.clinicSubscriptionPlan !== "premium") {
    throw new Error("La clinica no tiene habilitadas las reservas online")
  }

  if (!branch.onlineBookingEnabled) {
    throw new Error("Las reservas online no estan activas en esta sucursal")
  }

  return branch
}

export async function fetchBranchAppointmentsForDate(branchId: string, date: string): Promise<Appointment[]> {
  const supabase = getServiceRoleSupabaseClient() as any
  const { data, error } = await supabase
    .from("appointments")
    .select("*")
    .eq("branch_id", branchId)
    .eq("date", date)

  if (error) throw error

  return (data ?? []).map((row: any) => ({
    id: row.id,
    clinicId: row.clinic_id,
    branchId: row.branch_id ?? undefined,
    patientId: row.patient_id ?? undefined,
    professionalName: row.professional_name ?? undefined,
    googleCalendarId: row.google_calendar_id ?? undefined,
    googleEventId: row.google_event_id ?? undefined,
    bookingSource: row.booking_source ?? undefined,
    requesterFirstName: row.requester_first_name ?? undefined,
    requesterLastName: row.requester_last_name ?? undefined,
    requesterPhone: row.requester_phone ?? undefined,
    reservationDepositAmount: row.reservation_deposit_amount != null ? Number(row.reservation_deposit_amount) : undefined,
    reservationAcceptedTerms: row.reservation_accepted_terms ?? undefined,
    reservationReceipt: row.reservation_receipt ?? undefined,
    approvedAt: row.approved_at ?? undefined,
    date: row.date,
    startTime: row.start_time,
    endTime: row.end_time,
    status: row.status,
    type: row.type,
    notes: row.notes,
  }))
}

function sanitizeFileName(name: string) {
  return name.normalize("NFKD").replace(/[^\w.\-]/g, "_").replace(/_+/g, "_")
}

export async function uploadPublicBookingReceipt(
  clinicId: string,
  branchId: string,
  file: File,
): Promise<Attachment> {
  const type = file.type === "application/pdf" ? "pdf" : file.type.startsWith("image/") ? "image" : null
  if (!type) {
    throw new Error("El comprobante debe ser una imagen o un PDF")
  }

  const supabase = getServiceRoleSupabaseClient() as any
  const bucket = process.env.NEXT_PUBLIC_SUPABASE_DOCUMENTS_BUCKET || "clinic-documents"
  const objectPath = `${clinicId}/booking-receipts/${branchId}/${Date.now()}-${sanitizeFileName(file.name)}`
  const arrayBuffer = await file.arrayBuffer()
  const fileBytes = new Uint8Array(arrayBuffer)

  const { error: uploadError } = await supabase.storage
    .from(bucket)
    .upload(objectPath, fileBytes, { upsert: false, contentType: file.type || undefined })

  if (uploadError) {
    throw uploadError
  }

  const { data: signedData, error: signedError } = await supabase.storage
    .from(bucket)
    .createSignedUrl(objectPath, 60 * 60 * 24 * 7)

  if (signedError || !signedData?.signedUrl) {
    throw signedError ?? new Error("No se pudo generar el acceso al comprobante")
  }

  return {
    id: `receipt-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    name: file.name,
    type,
    url: signedData.signedUrl,
    storagePath: objectPath,
    uploadedAt: new Date().toISOString().split("T")[0],
  }
}
