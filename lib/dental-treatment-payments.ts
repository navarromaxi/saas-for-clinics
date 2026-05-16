import type { DentalTreatmentRecord, DentalTreatmentStatus, Payment } from "@/lib/types"

export function getLinkedPaymentsForDentalTreatment(paymentList: Payment[], treatmentId: string) {
  return paymentList.filter((payment) => (payment.dentalTreatmentIds ?? []).includes(treatmentId))
}

export function getLinkedPaymentForDentalTreatment(paymentList: Payment[], treatmentId: string) {
  return getLinkedPaymentsForDentalTreatment(paymentList, treatmentId)
    .sort((a, b) => b.date.localeCompare(a.date))
    [0]
}

export function getEffectiveDentalTreatmentStatus(
  treatment: DentalTreatmentRecord,
  payment?: Payment | Payment[],
): DentalTreatmentStatus {
  const paymentList = Array.isArray(payment) ? payment : payment ? [payment] : []
  if (paymentList.length === 0) return treatment.status
  const hasNonVoided = paymentList.some((item) => item.status !== "anulado")

  if (!hasNonVoided) return "cancelado"
  return treatment.status === "cancelado" ? "cancelado" : "presupuestado"
}

export function buildDentalPaymentDescription(treatments: DentalTreatmentRecord[], patientName: string) {
  if (treatments.length === 0) return ""

  const labels = treatments.map((treatment) =>
    `${treatment.planName}${treatment.tooth ? ` pieza ${treatment.tooth}` : ""}`,
  )

  return `Tratamiento dental - ${labels.join(", ")} - ${patientName}`
}
