import { getSupabaseClient } from "./client"

type MembershipRow = {
  clinic_id: string
  role: string
  clinics: { name: string } | { name: string }[] | null
}

export async function getCurrentClinicContext() {
  const supabase = getSupabaseClient() as any
  const { data: userData, error: userError } = await supabase.auth.getUser()

  if (userError) throw userError
  const userId = userData.user?.id
  if (!userId) throw new Error("No hay usuario autenticado")

  const { data, error } = await supabase
    .from("clinic_memberships")
    .select("clinic_id, role, clinics(name)")
    .eq("user_id", userId)
    .single()

  if (error || !data) {
    throw error ?? new Error("No se encontro membresia de clinica para el usuario")
  }

  const membership = data as MembershipRow
  const clinicsField = membership.clinics
  const clinicInfo = Array.isArray(clinicsField) ? clinicsField[0] : clinicsField

  return {
    clinicId: membership.clinic_id,
    role: membership.role,
    clinicName: clinicInfo?.name ?? "ForClinicsApp",
  }
}

