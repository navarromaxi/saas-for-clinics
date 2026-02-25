import { getSupabaseClient } from "./client"

export async function isUserActive(userId: string): Promise<boolean> {
  const supabase = getSupabaseClient() as any
  const { data, error } = await supabase
    .from("profiles")
    .select("is_active")
    .eq("user_id", userId)
    .maybeSingle()

  if (error) {
    // If column/table is not ready yet, do not block access.
    if (typeof error.code === "string" && (error.code === "42703" || error.code === "42P01")) {
      return true
    }
    throw error
  }

  if (!data || typeof data.is_active !== "boolean") return true
  return data.is_active
}

