import { NextRequest, NextResponse } from "next/server"
import { fetchBranchAppointmentsForDate, getPublicBookableBranch } from "@/lib/online-booking-server"
import { getBookableSlotsForBranch } from "@/lib/online-booking"

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ branchId: string }> },
) {
  try {
    const { branchId } = await params
    const branch = await getPublicBookableBranch(branchId)
    const searchParams = new URL(_request.url).searchParams
    const date = searchParams.get("date")

    if (!date) {
      return NextResponse.json({ error: "Falta la fecha para consultar disponibilidad" }, { status: 400 })
    }

    const appointments = await fetchBranchAppointmentsForDate(branchId, date)
    const slots = getBookableSlotsForBranch(branch, date, appointments)

    return NextResponse.json({
      branch: {
        id: branch.id,
        name: branch.name,
        clinicName: branch.clinicName,
        depositAmount: branch.onlineBookingDepositAmount ?? 500,
        slotIntervalMinutes: branch.onlineBookingSlotIntervalMinutes ?? 30,
        capacity: branch.onlineBookingCapacity ?? 1,
      },
      slots,
    })
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "No se pudo consultar la disponibilidad" },
      { status: 400 },
    )
  }
}
