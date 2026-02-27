import { getSupabaseClient } from "./client"
import { getSignedDocumentUrl, isStoragePath } from "./storage"

type MembershipRow = {
  clinic_id: string
  role: string
  clinics: { name: string; logo_url?: string | null } | { name: string; logo_url?: string | null }[] | null
}

export async function getCurrentClinicContext() {
  const supabase = getSupabaseClient() as any
  const { data: userData, error: userError } = await supabase.auth.getUser()

  if (userError) throw userError
  const userId = userData.user?.id
  if (!userId) throw new Error("No hay usuario autenticado")

  let { data, error } = await supabase
    .from("clinic_memberships")
    .select("clinic_id, role, clinics(name, logo_url)")
    .eq("user_id", userId)
    .single()

  if (error && (String(error.code) === "42703" || String(error.message ?? "").toLowerCase().includes("logo_url"))) {
    const fallback = await supabase
      .from("clinic_memberships")
      .select("clinic_id, role, clinics(name)")
      .eq("user_id", userId)
      .single()
    data = fallback.data
    error = fallback.error
  }

  if (error || !data) {
    throw error ?? new Error("No se encontro membresia de clinica para el usuario")
  }

  const membership = data as MembershipRow
  const clinicsField = membership.clinics
  const clinicInfo = Array.isArray(clinicsField) ? clinicsField[0] : clinicsField
  const logoPath = clinicInfo?.logo_url ?? undefined
  const logoUrl = logoPath
    ? (isStoragePath(logoPath) ? await getSignedDocumentUrl(logoPath).catch(() => undefined) : logoPath)
    : undefined

  return {
    clinicId: membership.clinic_id,
    role: membership.role,
    clinicName: clinicInfo?.name ?? "ForClinicsApp",
    clinicLogo: logoUrl,
  }
}
