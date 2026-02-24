import type { SessionTemplate } from "@/lib/types"
import { getSupabaseClient } from "./client"

type SessionTemplateRow = {
  id: string
  clinic_id: string
  name: string
  objectives: string
  techniques: string
  notes: string
}

function mapTemplateRow(row: SessionTemplateRow): SessionTemplate {
  return {
    id: row.id,
    name: row.name,
    objectives: row.objectives,
    techniques: row.techniques,
    notes: row.notes,
  }
}

export async function fetchSessionTemplatesFromSupabase(clinicId: string): Promise<SessionTemplate[]> {
  const supabase = getSupabaseClient() as any
  const { data, error } = await supabase
    .from("session_templates")
    .select("*")
    .eq("clinic_id", clinicId)
    .order("created_at", { ascending: true })

  if (error) throw error
  return (data ?? []).map((row: SessionTemplateRow) => mapTemplateRow(row))
}

export async function ensureDefaultSessionTemplatesInSupabase(
  clinicId: string,
  defaults: SessionTemplate[],
): Promise<SessionTemplate[]> {
  const existing = await fetchSessionTemplatesFromSupabase(clinicId)
  if (existing.length > 0) return existing

  const supabase = getSupabaseClient() as any
  const payload = defaults.map((template) => ({
    clinic_id: clinicId,
    name: template.name,
    objectives: template.objectives,
    techniques: template.techniques,
    notes: template.notes,
  }))

  const { data, error } = await supabase
    .from("session_templates")
    .insert(payload)
    .select("*")

  if (error) throw error
  return (data ?? []).map((row: SessionTemplateRow) => mapTemplateRow(row))
}

