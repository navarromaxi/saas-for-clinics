import type { Expense } from "@/lib/types"
import { getSupabaseClient } from "./client"

export type ExpenseRow = {
  id: string
  clinic_id: string
  branch_id: string | null
  date: string
  category: Expense["category"]
  amount: number | string
  description: string
  notes: string | null
}

export function mapExpenseRow(row: ExpenseRow): Expense {
  return {
    id: row.id,
    clinicId: row.clinic_id,
    branchId: row.branch_id ?? undefined,
    date: row.date,
    category: row.category,
    amount: Number(row.amount),
    description: row.description,
    notes: row.notes ?? "",
  }
}

function mapExpenseToInsert(clinicId: string, expense: Omit<Expense, "id" | "clinicId">) {
  return {
    clinic_id: clinicId,
    branch_id: expense.branchId ?? null,
    date: expense.date,
    category: expense.category,
    amount: expense.amount,
    description: expense.description,
    notes: expense.notes ?? null,
  }
}

function isMissingBranchColumnError(error: any): boolean {
  const code = String(error?.code ?? "")
  const details = String(error?.details ?? "").toLowerCase()
  const message = String(error?.message ?? "").toLowerCase()
  return code === "42703" || details.includes("branch_id") || message.includes("branch_id")
}

export async function fetchExpensesFromSupabase(clinicId: string): Promise<Expense[]> {
  const supabase = getSupabaseClient() as any
  const { data, error } = await supabase
    .from("expenses")
    .select("*")
    .eq("clinic_id", clinicId)
    .order("date", { ascending: false })

  if (error) {
    const details = String(error.details ?? "")
    const message = String(error.message ?? "")
    if (
      error.code === "42P01" ||
      error.code === "PGRST205" ||
      details.toLowerCase().includes("could not find the table") ||
      message.toLowerCase().includes("could not find the table")
    ) return []
    throw error
  }
  return (data ?? []).map((row: ExpenseRow) => mapExpenseRow(row))
}

export async function createExpenseInSupabase(
  clinicId: string,
  expense: Omit<Expense, "id" | "clinicId">,
): Promise<Expense> {
  const supabase = getSupabaseClient() as any
  let { data, error } = await supabase
    .from("expenses")
    .insert(mapExpenseToInsert(clinicId, expense))
    .select("*")
    .single()

  if (error && isMissingBranchColumnError(error)) {
    const fallbackPayload = mapExpenseToInsert(clinicId, expense)
    delete (fallbackPayload as any).branch_id
    const retry = await supabase.from("expenses").insert(fallbackPayload).select("*").single()
    data = retry.data
    error = retry.error
  }

  if (error || !data) throw error ?? new Error("No se pudo crear gasto")
  return mapExpenseRow(data as ExpenseRow)
}

export async function updateExpenseInSupabase(id: string, data: Partial<Expense>): Promise<void> {
  const supabase = getSupabaseClient() as any
  const payload: Record<string, unknown> = {}

  if (data.date !== undefined) payload.date = data.date
  if (data.branchId !== undefined) payload.branch_id = data.branchId || null
  if (data.category !== undefined) payload.category = data.category
  if (data.amount !== undefined) payload.amount = data.amount
  if (data.description !== undefined) payload.description = data.description
  if (data.notes !== undefined) payload.notes = data.notes || null

  if (Object.keys(payload).length === 0) return

  let { error } = await supabase.from("expenses").update(payload).eq("id", id)
  if (error && isMissingBranchColumnError(error) && "branch_id" in payload) {
    delete payload.branch_id
    const retry = await supabase.from("expenses").update(payload).eq("id", id)
    error = retry.error
  }
  if (error) throw error
}

export async function deleteExpenseInSupabase(id: string): Promise<void> {
  const supabase = getSupabaseClient() as any
  const { error } = await supabase.from("expenses").delete().eq("id", id)
  if (error) throw error
}
