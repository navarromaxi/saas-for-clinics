import { NextRequest, NextResponse } from "next/server"
import { fetchBranchAppointmentsForDate, getPublicBookableBranch, uploadPublicBookingReceipt } from "@/lib/online-booking-server"
import { getBookableSlotsForBranch } from "@/lib/online-booking"
import { getServiceRoleSupabaseClient } from "@/lib/supabase/server"

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ branchId: string }> },
) {
  try {
    const { branchId } = await params
    const branch = await getPublicBookableBranch(branchId)
    const formData = await request.formData()

    const date = String(formData.get("date") ?? "").trim()
    const startTime = String(formData.get("startTime") ?? "").trim()
    const endTime = String(formData.get("endTime") ?? "").trim()
    const firstName = String(formData.get("firstName") ?? "").trim()
    const lastName = String(formData.get("lastName") ?? "").trim()
    const phone = String(formData.get("phone") ?? "").trim()
    const notes = String(formData.get("notes") ?? "").trim()
    const acceptedTerms = String(formData.get("acceptedTerms") ?? "") === "true"
    const receipt = formData.get("receipt")

    if (!date || !startTime || !endTime) {
      return NextResponse.json({ error: "Faltan datos del horario solicitado" }, { status: 400 })
    }

    if (!firstName || !lastName || !phone) {
      return NextResponse.json({ error: "Completa nombre, apellido y celular" }, { status: 400 })
    }

    if (!acceptedTerms) {
      return NextResponse.json({ error: "Debes aceptar las condiciones de la seña" }, { status: 400 })
    }

    if (!(receipt instanceof File) || receipt.size === 0) {
      return NextResponse.json({ error: "Adjunta el comprobante de reserva" }, { status: 400 })
    }

    const existingAppointments = await fetchBranchAppointmentsForDate(branchId, date)
    const matchingSlot = getBookableSlotsForBranch(branch, date, existingAppointments).find(
      (slot) => slot.startTime === startTime && slot.endTime === endTime,
    )

    if (!matchingSlot || matchingSlot.availableCapacity <= 0) {
      return NextResponse.json({ error: "Ese horario ya no esta disponible" }, { status: 409 })
    }

    const reservationReceipt = await uploadPublicBookingReceipt(branch.clinicId, branch.id, receipt)
    const supabase = getServiceRoleSupabaseClient() as any

    const { data, error } = await supabase
      .from("appointments")
      .insert({
        clinic_id: branch.clinicId,
        branch_id: branch.id,
        patient_id: null,
        professional_name: null,
        google_calendar_id: null,
        google_event_id: null,
        booking_source: "online",
        requester_first_name: firstName,
        requester_last_name: lastName,
        requester_phone: phone,
        reservation_deposit_amount: branch.onlineBookingDepositAmount ?? 500,
        reservation_accepted_terms: true,
        reservation_receipt: reservationReceipt,
        approved_at: null,
        date,
        start_time: startTime,
        end_time: endTime,
        status: "pendiente_confirmacion",
        type: "Reserva online",
        notes,
      })
      .select("id")
      .single()

    if (error || !data) {
      throw error ?? new Error("No se pudo registrar la solicitud de turno")
    }

    return NextResponse.json({
      success: true,
      appointmentId: data.id,
      message: "Reserva solicitada correctamente. Tu horario ya fue registrado.",
    })
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "No se pudo crear la solicitud" },
      { status: 400 },
    )
  }
}
