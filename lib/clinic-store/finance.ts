"use client"

import { useCallback } from "react"
import type { Dispatch, SetStateAction, MutableRefObject } from "react"
import { assertPersistedId } from "../mutation-feedback"
import type { createRetryableCreates } from "../retryable-mutation"
import type { Payment, Expense, BillingPlan, Clinic } from "../types"
import { createPaymentInSupabase, deletePaymentInSupabase, fetchPaymentsFromSupabase, updatePaymentInSupabase } from "../supabase/payments"
import { createExpenseInSupabase, deleteExpenseInSupabase, updateExpenseInSupabase } from "../supabase/expenses"
import { createBillingPlanInSupabase, deleteBillingPlanInSupabase, updateBillingPlanInSupabase } from "../supabase/plans"
import { reassignSessionPackage } from "../payment-packages"
import { generateId } from "./helpers"

export function useFinanceActions({ supabaseEnabled, clinic, payments, setPayments, setExpenses, setBillingPlans, pendingCreates }: {
  supabaseEnabled: boolean
  clinic: Clinic
  payments: Payment[]
  setPayments: Dispatch<SetStateAction<Payment[]>>
  setExpenses: Dispatch<SetStateAction<Expense[]>>
  setBillingPlans: Dispatch<SetStateAction<BillingPlan[]>>
  pendingCreates: MutableRefObject<ReturnType<typeof createRetryableCreates>>
}) {
  // Payments
  const addPayment = useCallback(async (data: Omit<Payment, "id" | "clinicId">) => {
    const payment: Payment = supabaseEnabled ? await pendingCreates.current.run(
      JSON.stringify(["payment", clinic.id, data]), (id) => createPaymentInSupabase(clinic.id, data, id),
    ) : { ...data, id: generateId("pay"), clinicId: clinic.id }
    setPayments(prev => [...prev.filter((item) => item.id !== payment.id), payment])

    return payment
  }, [clinic.id, supabaseEnabled, setPayments, pendingCreates])

  const updatePayment = useCallback(async (id: string, data: Partial<Payment>) => {
    if (supabaseEnabled) {
      assertPersistedId(id)
      await updatePaymentInSupabase(id, data)
    }
    setPayments(prev => prev.map(p => p.id === id ? { ...p, ...data } : p))

  }, [supabaseEnabled, setPayments])

  const deletePayment = useCallback(async (id: string) => {
    if (supabaseEnabled) {
      assertPersistedId(id)
      await deletePaymentInSupabase(id)
    }
    setPayments(prev => prev.filter(p => p.id !== id))

  }, [supabaseEnabled, setPayments])

  const assignSessionToPackage = useCallback(async (sessionId: string, paymentId?: string) => {
    const nextPayments = reassignSessionPackage(payments, sessionId, paymentId)

    if (supabaseEnabled) {
      const changedPayments = nextPayments.filter((nextPayment) => {
        const previousPayment = payments.find((payment) => payment.id === nextPayment.id)
        const previousLinked = previousPayment?.linkedSessionIds ?? []
        const nextLinked = nextPayment.linkedSessionIds ?? []
        return JSON.stringify(previousLinked) !== JSON.stringify(nextLinked)
      })

      try {
        for (const payment of changedPayments) {
          assertPersistedId(payment.id)
          await updatePaymentInSupabase(payment.id, {
            linkedSessionIds: payment.linkedSessionIds ?? [],
            paymentKind: payment.paymentKind,
          })
        }
      } catch (error) {
        const current = await fetchPaymentsFromSupabase(clinic.id).catch(() => null)
        if (current) setPayments(current)
        throw error
      }
    }
    setPayments(nextPayments)
  }, [clinic.id, payments, supabaseEnabled, setPayments])

  const getPatientPayments = useCallback((patientId: string) => {
    return payments.filter(p => p.patientId === patientId).sort((a, b) => b.date.localeCompare(a.date))
  }, [payments])

  // Expenses
  const addExpense = useCallback(async (data: Omit<Expense, "id" | "clinicId">) => {
    const expense: Expense = supabaseEnabled ? await createExpenseInSupabase(clinic.id, data) : { ...data, id: generateId("exp"), clinicId: clinic.id }
    setExpenses(prev => [...prev, expense])

    return expense
  }, [clinic.id, supabaseEnabled, setExpenses])

  const updateExpense = useCallback(async (id: string, data: Partial<Expense>) => {
    if (supabaseEnabled) {
      assertPersistedId(id)
      await updateExpenseInSupabase(id, data)
    }
    setExpenses(prev => prev.map(e => e.id === id ? { ...e, ...data } : e))

  }, [supabaseEnabled, setExpenses])

  const deleteExpense = useCallback(async (id: string) => {
    if (supabaseEnabled) {
      assertPersistedId(id)
      await deleteExpenseInSupabase(id)
    }
    setExpenses(prev => prev.filter(e => e.id !== id))

  }, [supabaseEnabled, setExpenses])

  const addBillingPlan = useCallback(async (data: Omit<BillingPlan, "id" | "clinicId" | "createdAt" | "updatedAt">) => {
    const now = new Date().toISOString().split("T")[0]
    const plan: BillingPlan = supabaseEnabled ? await createBillingPlanInSupabase(clinic.id, data) : { ...data, id: generateId("plan"), clinicId: clinic.id, createdAt: now, updatedAt: now }
    setBillingPlans((prev) => [plan, ...prev])

    return plan
  }, [clinic.id, supabaseEnabled, setBillingPlans])

  const updateBillingPlan = useCallback(async (id: string, data: Partial<BillingPlan>) => {
    const now = new Date().toISOString().split("T")[0]
    if (supabaseEnabled) {
      assertPersistedId(id)
      await updateBillingPlanInSupabase(id, data)
    }
    setBillingPlans((prev) => prev.map((plan) => (plan.id === id ? { ...plan, ...data, updatedAt: now } : plan)))

  }, [supabaseEnabled, setBillingPlans])

  const deleteBillingPlan = useCallback(async (id: string) => {
    if (supabaseEnabled) {
      assertPersistedId(id)
      await deleteBillingPlanInSupabase(id)
    }
    setBillingPlans((prev) => prev.filter((plan) => plan.id !== id))

  }, [supabaseEnabled, setBillingPlans])

  return { addPayment, updatePayment, deletePayment, assignSessionToPackage, getPatientPayments, addExpense, updateExpense, deleteExpense, addBillingPlan, updateBillingPlan, deleteBillingPlan }
}
