import type { Payment } from "@/lib/types"

export function isPackagePayment(payment: Payment) {
  return payment.paymentKind === "cuponera"
}

export function getPackageUsage(payment: Payment) {
  const total = payment.packageSessionsTotal ?? 0
  const linked = payment.linkedSessionIds ?? []
  const used = linked.length
  return {
    total,
    used,
    remaining: Math.max(total - used, 0),
  }
}

export function getPackageDisplayName(payment: Payment) {
  const accountName = payment.accountName?.trim()
  const description = payment.description?.trim()

  if (accountName) return accountName
  if (description) return description

  return `Cuponera de ${payment.packageSessionsTotal ?? 0} sesiones`
}

export function getSessionPaymentCoverage(payments: Payment[], sessionId: string) {
  const directPayment = payments.find(
    (payment) =>
      payment.status === "pagado" &&
      !isPackagePayment(payment) &&
      payment.sessionId === sessionId,
  )

  if (directPayment) {
    return { type: "individual" as const, payment: directPayment }
  }

  const packagePayment = payments.find(
    (payment) =>
      payment.status === "pagado" &&
      isPackagePayment(payment) &&
      (payment.linkedSessionIds ?? []).includes(sessionId),
  )

  if (packagePayment) {
    return { type: "cuponera" as const, payment: packagePayment }
  }

  return null
}

export function getAssignedPackagePayment(payments: Payment[], sessionId: string) {
  return (
    payments.find(
      (payment) =>
        isPackagePayment(payment) &&
        (payment.linkedSessionIds ?? []).includes(sessionId),
    ) ?? null
  )
}

export function reassignSessionPackage(payments: Payment[], sessionId: string, targetPaymentId?: string) {
  return payments.map((payment) => {
    if (!isPackagePayment(payment)) return payment

    const currentLinkedIds = payment.linkedSessionIds ?? []
    const withoutSession = currentLinkedIds.filter((linkedSessionId) => linkedSessionId !== sessionId)

    if (!targetPaymentId || payment.id !== targetPaymentId) {
      return withoutSession.length === currentLinkedIds.length
        ? payment
        : { ...payment, linkedSessionIds: withoutSession }
    }

    if (withoutSession.includes(sessionId)) {
      return { ...payment, linkedSessionIds: withoutSession }
    }

    return { ...payment, linkedSessionIds: [...withoutSession, sessionId] }
  })
}
