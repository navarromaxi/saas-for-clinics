"use client"

import { useCallback } from "react"
import type { Dispatch, SetStateAction } from "react"
import { getSupabaseClient } from "../supabase/client"
import { isUserActive } from "../supabase/auth-access"

export function useAuthActions({ supabaseEnabled, setIsAuthenticated }: {
  supabaseEnabled: boolean
  setIsAuthenticated: Dispatch<SetStateAction<boolean>>
}) {
  const login = useCallback(async (email: string, password: string) => {
    if (!supabaseEnabled) {
      return { ok: false, error: "Supabase no esta configurado. Revisa NEXT_PUBLIC_SUPABASE_URL y NEXT_PUBLIC_SUPABASE_ANON_KEY." }
    }

    try {
      const supabase = getSupabaseClient()
      const { data, error } = await supabase.auth.signInWithPassword({ email, password })
      if (error || !data.session) {
        return { ok: false, error: error?.message ?? "Credenciales invalidas" }
      }
      const active = await isUserActive(data.user.id)
      if (!active) {
        await supabase.auth.signOut()
        return { ok: false, error: "Tu cuenta esta suspendida. Contacta al administrador." }
      }
      return { ok: true }
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : "No se pudo iniciar sesion" }
    }
  }, [supabaseEnabled])

  const logout = useCallback(async () => {
    if (supabaseEnabled) {
      try {
        const supabase = getSupabaseClient()
        await supabase.auth.signOut()
      } catch (error) {
        console.error("No se pudo cerrar sesion en Supabase", error)
      }
    }
    setIsAuthenticated(false)
  }, [supabaseEnabled, setIsAuthenticated])

  return { login, logout }
}
