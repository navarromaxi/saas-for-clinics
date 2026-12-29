import type { Supply, SupplyMovement } from "@/lib/types"
import { getSupabaseClient } from "./client"

type SupplyRow = {
  id: string
  clinic_id: string
  branch_id: string | null
  name: string
  category: Supply["category"]
  unit: Supply["unit"]
  current_stock: number
  minimum_stock: number
  unit_cost: number | null
  supplier: string | null
  description: string | null
  is_active: boolean
  created_at: string
  updated_at: string
}

type SupplyMovementRow = {
  id: string
  clinic_id: string
  supply_id: string
  branch_id: string | null
  type: SupplyMovement["type"]
  quantity: number
  previous_stock: number
  new_stock: number
  unit_cost: number | null
  notes: string | null
  date: string
  created_at: string
}

function mapSupplyRow(row: SupplyRow): Supply {
  return {
    id: row.id,
    clinicId: row.clinic_id,
    branchId: row.branch_id ?? undefined,
    name: row.name,
    category: row.category,
    unit: row.unit,
    currentStock: row.current_stock,
    minimumStock: row.minimum_stock,
    unitCost: row.unit_cost ?? undefined,
    supplier: row.supplier ?? undefined,
    description: row.description ?? undefined,
    isActive: row.is_active,
    createdAt: row.created_at.slice(0, 10),
    updatedAt: row.updated_at.slice(0, 10),
  }
}

function mapSupplyMovementRow(row: SupplyMovementRow): SupplyMovement {
  return {
    id: row.id,
    clinicId: row.clinic_id,
    supplyId: row.supply_id,
    branchId: row.branch_id ?? undefined,
    type: row.type,
    quantity: row.quantity,
    previousStock: row.previous_stock,
    newStock: row.new_stock,
    unitCost: row.unit_cost ?? undefined,
    notes: row.notes ?? undefined,
    date: row.date,
    createdAt: row.created_at.slice(0, 10),
  }
}

function isMissingSuppliesTableError(error: any): boolean {
  const code = String(error?.code ?? "")
  const message = String(error?.message ?? "").toLowerCase()
  const details = String(error?.details ?? "").toLowerCase()
  return (
    code === "42P01" ||
    code === "PGRST205" ||
    message.includes("supplies") ||
    details.includes("supplies") ||
    message.includes("supply_movements") ||
    details.includes("supply_movements")
  )
}

export async function fetchSuppliesFromSupabase(clinicId: string): Promise<Supply[]> {
  const supabase = getSupabaseClient() as any
  const { data, error } = await supabase
    .from("supplies")
    .select("*")
    .eq("clinic_id", clinicId)
    .order("is_active", { ascending: false })
    .order("name", { ascending: true })

  if (error) {
    if (isMissingSuppliesTableError(error)) return []
    throw error
  }

  return (data ?? []).map((row: SupplyRow) => mapSupplyRow(row))
}

export async function fetchSupplyMovementsFromSupabase(clinicId: string): Promise<SupplyMovement[]> {
  const supabase = getSupabaseClient() as any
  const { data, error } = await supabase
    .from("supply_movements")
    .select("*")
    .eq("clinic_id", clinicId)
    .order("date", { ascending: false })
    .order("created_at", { ascending: false })

  if (error) {
    if (isMissingSuppliesTableError(error)) return []
    throw error
  }

  return (data ?? []).map((row: SupplyMovementRow) => mapSupplyMovementRow(row))
}

export async function createSupplyInSupabase(
  clinicId: string,
  supply: Omit<Supply, "id" | "clinicId" | "createdAt" | "updatedAt">,
): Promise<Supply> {
  const supabase = getSupabaseClient() as any
  const { data, error } = await supabase
    .from("supplies")
    .insert({
      clinic_id: clinicId,
      branch_id: supply.branchId ?? null,
      name: supply.name.trim(),
      category: supply.category,
      unit: supply.unit,
      current_stock: supply.currentStock,
      minimum_stock: supply.minimumStock,
      unit_cost: supply.unitCost ?? null,
      supplier: supply.supplier?.trim() || null,
      description: supply.description?.trim() || null,
      is_active: supply.isActive,
    })
    .select("*")
    .single()

  if (error) throw error
  return mapSupplyRow(data as SupplyRow)
}

export async function updateSupplyInSupabase(id: string, data: Partial<Supply>): Promise<void> {
  const supabase = getSupabaseClient() as any
  const payload: Record<string, unknown> = {}
  if (data.branchId !== undefined) payload.branch_id = data.branchId ?? null
  if (data.name !== undefined) payload.name = data.name.trim()
  if (data.category !== undefined) payload.category = data.category
  if (data.unit !== undefined) payload.unit = data.unit
  if (data.currentStock !== undefined) payload.current_stock = data.currentStock
  if (data.minimumStock !== undefined) payload.minimum_stock = data.minimumStock
  if (data.unitCost !== undefined) payload.unit_cost = data.unitCost ?? null
  if (data.supplier !== undefined) payload.supplier = data.supplier?.trim() || null
  if (data.description !== undefined) payload.description = data.description?.trim() || null
  if (data.isActive !== undefined) payload.is_active = data.isActive
  if (Object.keys(payload).length === 0) return

  const { error } = await supabase.from("supplies").update(payload).eq("id", id)
  if (error) throw error
}

export async function deleteSupplyInSupabase(id: string): Promise<void> {
  const supabase = getSupabaseClient() as any
  const { error } = await supabase.from("supplies").delete().eq("id", id)
  if (error) throw error
}

export async function createSupplyMovementInSupabase(
  clinicId: string,
  movement: Omit<SupplyMovement, "id" | "clinicId" | "createdAt">,
  requestId?: string,
): Promise<SupplyMovement> {
  const supabase = getSupabaseClient() as any
  const { data, error } = await supabase
    .from("supply_movements")
    .upsert({
      ...(requestId ? { id: requestId } : {}),
      clinic_id: clinicId,
      supply_id: movement.supplyId,
      branch_id: movement.branchId ?? null,
      type: movement.type,
      quantity: movement.quantity,
      previous_stock: movement.previousStock,
      new_stock: movement.newStock,
      unit_cost: movement.unitCost ?? null,
      notes: movement.notes?.trim() || null,
      date: movement.date,
    })
    .select("*")
    .single()

  if (error) throw error
  return mapSupplyMovementRow(data as SupplyMovementRow)
}
