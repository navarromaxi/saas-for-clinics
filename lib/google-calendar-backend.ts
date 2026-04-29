import { NextRequest } from "next/server"
import { getServiceRoleSupabaseClient, getServerSupabaseClient } from "@/lib/supabase/server"

type BranchAccessContext = {
  userId: string
  clinicId: string
  branch: {
    id: string
    clinic_id: string
    name: string
    google_calendar_id: string | null
    google_calendar_summary: string | null
    google_calendar_connected: boolean | null
  }
}

function getBearerToken(request: NextRequest) {
  const header = request.headers.get("authorization") ?? ""
  const match = header.match(/^Bearer\s+(.+)$/i)
  return match?.[1]?.trim() ?? ""
}

export async function requireBranchAccess(request: NextRequest, branchId: string): Promise<BranchAccessContext> {
  const accessToken = getBearerToken(request)
  if (!accessToken) {
    throw new Error("Falta la sesion del usuario para operar Google Calendar")
  }

  const authClient = getServerSupabaseClient()
  const { data: userData, error: userError } = await authClient.auth.getUser(accessToken)
  if (userError || !userData.user) {
    throw new Error("La sesion del usuario no es valida")
  }

  const supabase = getServiceRoleSupabaseClient() as any
  const { data: branch, error: branchError } = await supabase
    .from("clinic_branches")
    .select("id, clinic_id, name, google_calendar_id, google_calendar_summary, google_calendar_connected")
    .eq("id", branchId)
    .single()

  if (branchError || !branch) {
    throw new Error("No se encontro la sucursal solicitada")
  }

  const membership = await supabase
    .from("clinic_memberships")
    .select("clinic_id")
    .eq("clinic_id", branch.clinic_id)
    .eq("user_id", userData.user.id)
    .maybeSingle()

  if (membership.error || !membership.data) {
    throw new Error("No tienes acceso a esta sucursal")
  }

  return {
    userId: userData.user.id,
    clinicId: branch.clinic_id,
    branch,
  }
}
