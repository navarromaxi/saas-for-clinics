import { getSupabaseClient } from "./client"

type ProfileRow = {
  full_name?: string | null
  job_title?: string | null
}

export async function fetchCurrentUserProfileFromSupabase(): Promise<{ fullName: string; jobTitle: string } | null> {
  const supabase = getSupabaseClient() as any
  const { data: userData, error: userError } = await supabase.auth.getUser()

  if (userError) throw userError
  const userId = userData.user?.id
  if (!userId) return null

  const { data, error } = await supabase
    .from("profiles")
    .select("full_name, job_title")
    .eq("user_id", userId)
    .maybeSingle()

  if (error) {
    const code = String(error.code ?? "")
    const message = String(error.message ?? "").toLowerCase()
    if (code === "42703" || code === "42P01" || code === "PGRST205" || message.includes("job_title") || message.includes("could not find the table")) {
      return null
    }
    throw error
  }

  const profile = data as ProfileRow | null
  if (!profile) return null

  return {
    fullName: profile.full_name ?? "",
    jobTitle: profile.job_title ?? "",
  }
}

export async function updateCurrentUserProfileInSupabase(data: { fullName?: string; jobTitle?: string }) {
  const supabase = getSupabaseClient() as any
  const { data: userData, error: userError } = await supabase.auth.getUser()

  if (userError) throw userError
  const userId = userData.user?.id
  if (!userId) throw new Error("No hay usuario autenticado")

  const payload: Record<string, string> = {}
  if (typeof data.fullName === "string") payload.full_name = data.fullName
  if (typeof data.jobTitle === "string") payload.job_title = data.jobTitle

  if (Object.keys(payload).length === 0) return

  const { error } = await supabase
    .from("profiles")
    .update(payload)
    .eq("user_id", userId)

  if (!error) return

  const code = String(error.code ?? "")
  const message = String(error.message ?? "").toLowerCase()
  if ((code === "42703" || code === "PGRST204" || message.includes("job_title")) && typeof data.fullName === "string") {
    const fallback = await supabase
      .from("profiles")
      .update({ full_name: data.fullName })
      .eq("user_id", userId)
    if (fallback.error) throw fallback.error
    return
  }

  throw error
}
