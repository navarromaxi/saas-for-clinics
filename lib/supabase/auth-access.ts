import { getSupabaseClient } from "./client"

export async function isUserActive(userId: string): Promise<boolean> {
  const supabase = getSupabaseClient() as any
  const { data, error } = await supabase
    .from("profiles")
    .select("is_active")
    .eq("user_id", userId)
    .maybeSingle()

  if (error) {
    const details = String(error.details ?? "")
    const message = String(error.message ?? "")
    // If column/table is not ready yet, do not block access.
    if (
      typeof error.code === "string" &&
      (
        error.code === "42703" ||
        error.code === "42P01" ||
        error.code === "PGRST205" ||
        details.toLowerCase().includes("could not find the table") ||
        message.toLowerCase().includes("could not find the table")
      )
    ) {
      return true
    }
    throw error
  }

  if (!data || typeof data.is_active !== "boolean") return true
  return data.is_active
}
