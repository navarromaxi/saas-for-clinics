import type { Professional } from "@/lib/types"
import { getSupabaseClient } from "./client"

type ProfessionalRow = {
  id: string
  clinic_id: string
  first_name: string
  last_name: string
  role: string
  specialty: string | null
  phone: string | null
  email: string | null
  notes: string | null
  is_active: boolean
  created_at: string
  updated_at: string
}

function mapProfessionalRow(row: ProfessionalRow): Professional {
  return {
    id: row.id,
    clinicId: row.clinic_id,
    firstName: row.first_name,
    lastName: row.last_name,
    role: row.role,
    specialty: row.specialty ?? undefined,
    phone: row.phone ?? undefined,
    email: row.email ?? undefined,
    notes: row.notes ?? undefined,
    isActive: row.is_active,
    createdAt: row.created_at.slice(0, 10),
    updatedAt: row.updated_at.slice(0, 10),
  }
}

function isMissingProfessionalsTableError(error: any): boolean {
  const code = String(error?.code ?? "")
  const message = String(error?.message ?? "").toLowerCase()
  const details = String(error?.details ?? "").toLowerCase()
  return (
    code === "42P01" ||
    code === "PGRST205" ||
    message.includes("professionals") ||
    details.includes("professionals")
  )
}

export async function fetchProfessionalsFromSupabase(clinicId: string): Promise<Professional[]> {
  const supabase = getSupabaseClient() as any
  const { data, error } = await supabase
    .from("professionals")
    .select("*")
    .eq("clinic_id", clinicId)
    .order("is_active", { ascending: false })
    .order("last_name", { ascending: true })
    .order("first_name", { ascending: true })

  if (error) {
    if (isMissingProfessionalsTableError(error)) return []
    throw error
  }

  return (data ?? []).map((row: ProfessionalRow) => mapProfessionalRow(row))
}

export async function createProfessionalInSupabase(
  clinicId: string,
  professional: Omit<Professional, "id" | "clinicId" | "createdAt" | "updatedAt">,
): Promise<Professional> {
  const supabase = getSupabaseClient() as any
  const { data, error } = await supabase
    .from("professionals")
    .insert({
      clinic_id: clinicId,
      first_name: professional.firstName.trim(),
      last_name: professional.lastName.trim(),
      role: professional.role.trim(),
      specialty: professional.specialty?.trim() || null,
      phone: professional.phone?.trim() || null,
      email: professional.email?.trim() || null,
      notes: professional.notes?.trim() || null,
      is_active: professional.isActive,
    })
    .select("*")
    .single()

  if (error) throw error
  return mapProfessionalRow(data as ProfessionalRow)
}

export async function updateProfessionalInSupabase(id: string, data: Partial<Professional>): Promise<void> {
  const supabase = getSupabaseClient() as any
  const payload: Record<string, unknown> = {}
  if (data.firstName !== undefined) payload.first_name = data.firstName.trim()
  if (data.lastName !== undefined) payload.last_name = data.lastName.trim()
  if (data.role !== undefined) payload.role = data.role.trim()
  if (data.specialty !== undefined) payload.specialty = data.specialty?.trim() || null
  if (data.phone !== undefined) payload.phone = data.phone?.trim() || null
  if (data.email !== undefined) payload.email = data.email?.trim() || null
  if (data.notes !== undefined) payload.notes = data.notes?.trim() || null
  if (data.isActive !== undefined) payload.is_active = data.isActive
  if (Object.keys(payload).length === 0) return

  const { error } = await supabase.from("professionals").update(payload).eq("id", id)
  if (error) throw error
}

export async function deleteProfessionalInSupabase(id: string): Promise<void> {
  const supabase = getSupabaseClient() as any
  const { error } = await supabase.from("professionals").delete().eq("id", id)
  if (error) throw error
}
