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

  const totalPaid = paymentList
    .filter((item) => item.status === "pagado")
    .reduce((sum, item) => sum + item.amount, 0)
  const hasPending = paymentList.some((item) => item.status === "pendiente")
  const hasNonVoided = paymentList.some((item) => item.status !== "anulado")

  if (!hasNonVoided) return "cancelado"
  if (totalPaid >= treatment.amount) return "realizado"
  if (totalPaid > 0) return hasPending ? "en_proceso" : "realizado"
  if (hasPending) {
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
