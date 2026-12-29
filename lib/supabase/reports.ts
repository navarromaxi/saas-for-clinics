import type { Appointment, Expense, Patient, Payment, Session } from "@/lib/types"
import type { ReportDateRange } from "@/lib/report-range"
import { getSupabaseClient } from "./client"
import { readAllPages } from "./read-pages"
import { mapPaymentRow, type PaymentRow } from "./payments"
import { mapExpenseRow, type ExpenseRow } from "./expenses"

export type ReportData = {
  patients: Pick<Patient, "id" | "firstName" | "lastName" | "createdAt">[]
  sessions: Pick<Session, "id" | "date" | "branchId">[]
  appointments: Pick<Appointment, "id" | "date" | "branchId">[]
  payments: Payment[]
  expenses: Expense[]
}
export const EMPTY_REPORT: ReportData = { patients: [], sessions: [], appointments: [], payments: [], expenses: [] }

type ActivityRow = { id: string; date: string; branch_id: string | null }
type PatientRow = { id: string; first_name: string; last_name: string; created_at: string }

export async function fetchReportData(clinicId: string, range: ReportDateRange, trend: ReportDateRange): Promise<ReportData> {
  const db = getSupabaseClient() as any
  const read = <T,>(table: string, columns: string, includeTrend = false) => readAllPages<T>((from, to) => {
    let query = db.from(table).select(columns).eq("clinic_id", clinicId)
    if (includeTrend) {
      // Two bounded intervals preserve the six-month chart even for a historic report,
      // without downloading all the intervening years.
      query = query.or(`and(date.gte.${range.from},date.lte.${range.to}),and(date.gte.${trend.from},date.lte.${trend.to})`)
    } else {
      query = query.gte("date", range.from).lte("date", range.to)
    }
    return query.order("date").order("id").range(from, to)
  })
  const [payments, expenses, sessions, appointments, newPatients] = await Promise.all([
    read<PaymentRow>("payments", "id,clinic_id,branch_id,patient_id,session_id,payment_kind,account_name,package_sessions_total,linked_session_ids,dental_treatment_ids,amount,method,card_type,card_brand,status,date,description", true),
    read<ExpenseRow>("expenses", "id,clinic_id,branch_id,date,category,amount,description", true),
    read<ActivityRow>("sessions", "id,date,branch_id", true),
    read<ActivityRow>("appointments", "id,date,branch_id"),
    readAllPages<PatientRow>((from, to) => db.from("patients").select("id,first_name,last_name,created_at")
      .eq("clinic_id", clinicId).gte("created_at", range.from).lte("created_at", `${range.to}T23:59:59.999999`)
      .order("created_at").order("id").range(from, to)),
  ])
  const patientsById = new Map(newPatients.map((patient) => [patient.id, patient]))
  const missingIds = [...new Set(payments.filter((payment) => payment.date >= range.from && payment.date <= range.to)
    .map((payment) => payment.patient_id).filter((id) => id && !patientsById.has(id)))]
  for (let i = 0; i < missingIds.length; i += 100) {
    const { data, error } = await db.from("patients").select("id,first_name,last_name,created_at")
      .eq("clinic_id", clinicId).in("id", missingIds.slice(i, i + 100))
    if (error) throw error
    for (const patient of (data ?? []) as PatientRow[]) patientsById.set(patient.id, patient)
  }
  const mapActivity = (row: ActivityRow) => ({ id: row.id, date: row.date, branchId: row.branch_id ?? undefined })
  return {
    patients: [...patientsById.values()].map((row) => ({ id: row.id, firstName: row.first_name, lastName: row.last_name, createdAt: row.created_at.slice(0, 10) })),
    payments: await Promise.all(payments.map((row) => mapPaymentRow(row, false))),
    expenses: expenses.map(mapExpenseRow), sessions: sessions.map(mapActivity), appointments: appointments.map(mapActivity),
  }
}
