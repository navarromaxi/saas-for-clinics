import type { DentalTreatmentRecord, DentalTreatmentStatus, Payment } from "@/lib/types"

export function getLinkedPaymentForDentalTreatment(paymentList: Payment[], treatmentId: string) {
  return paymentList.find((payment) => (payment.dentalTreatmentIds ?? []).includes(treatmentId))
}

export function getEffectiveDentalTreatmentStatus(
  treatment: DentalTreatmentRecord,
  payment?: Payment,
): DentalTreatmentStatus {
  if (!payment) return treatment.status
  if (payment.status === "anulado") return "cancelado"
  if (payment.status === "pagado") return "realizado"
  if (payment.status === "pendiente") {
    if (treatment.status === "realizado") return "realizado"
    if (treatment.status === "cancelado") return "cancelado"
    return "aceptado"
  }
  return treatment.status
}

export function buildDentalPaymentDescription(treatments: DentalTreatmentRecord[], patientName: string) {
  if (treatments.length === 0) return ""

  const labels = treatments.map((treatment) =>
    `${treatment.planName}${treatment.tooth ? ` pieza ${treatment.tooth}` : ""}`,
  )

  return `Tratamiento dental - ${labels.join(", ")} - ${patientName}`
}
