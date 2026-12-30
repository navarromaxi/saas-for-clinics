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
  const { data, error } = await supabase
    .from("expenses")
    .insert(mapExpenseToInsert(clinicId, expense))
    .select("*")
    .single()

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

  const { error } = await supabase.from("expenses").update(payload).eq("id", id)
  if (error) throw error
}

export async function deleteExpenseInSupabase(id: string): Promise<void> {
  const supabase = getSupabaseClient() as any
  const { error } = await supabase.from("expenses").delete().eq("id", id)
  if (error) throw error
}
