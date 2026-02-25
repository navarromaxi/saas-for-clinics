"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import Link from "next/link"
import { ArrowLeft, KeyRound } from "lucide-react"
import { Space_Grotesk } from "next/font/google"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { toast } from "sonner"
import { getSupabaseClient, isSupabaseConfigured } from "@/lib/supabase/client"

const spaceGrotesk = Space_Grotesk({ subsets: ["latin"] })

export default function ResetPasswordPage() {
  const [password, setPassword] = useState("")
  const [confirmPassword, setConfirmPassword] = useState("")
  const [loading, setLoading] = useState(false)
  const router = useRouter()

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!isSupabaseConfigured()) {
      toast.error("Supabase no esta configurado")
      return
    }

    if (password.length < 8) {
      toast.error("La contrasena debe tener al menos 8 caracteres")
      return
    }

    if (password !== confirmPassword) {
      toast.error("Las contrasenas no coinciden")
      return
    }

    try {
      setLoading(true)
      const supabase = getSupabaseClient()
      const { error } = await supabase.auth.updateUser({ password })
      if (error) {
        toast.error(error.message)
        return
      }
      toast.success("Contrasena actualizada correctamente")
      router.push("/login")
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo actualizar la contrasena")
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className={`${spaceGrotesk.className} flex min-h-screen items-center justify-center bg-slate-950 px-4 py-10`}>
      <div className="w-full max-w-md rounded-2xl border border-white/10 bg-slate-900/70 p-6 backdrop-blur">
        <div className="mb-6">
          <h1 className="text-xl font-semibold text-white">Nueva contrasena</h1>
          <p className="mt-1 text-sm text-slate-300">Define una contrasena nueva para tu cuenta.</p>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <div className="flex flex-col gap-2">
            <Label htmlFor="password" className="text-slate-200">Nueva contrasena</Label>
            <Input
              id="password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              className="border-slate-700 bg-slate-900/80 text-slate-100 placeholder:text-slate-500"
            />
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="confirmPassword" className="text-slate-200">Repetir contrasena</Label>
            <Input
              id="confirmPassword"
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              required
              className="border-slate-700 bg-slate-900/80 text-slate-100 placeholder:text-slate-500"
            />
          </div>

          <Button type="submit" disabled={loading} className="bg-cyan-400 text-slate-950 hover:bg-cyan-300">
            <KeyRound className="mr-2 h-4 w-4" />
            {loading ? "Guardando..." : "Guardar contrasena"}
          </Button>
        </form>

        <div className="mt-4">
          <Link href="/login" className="inline-flex items-center gap-2 text-sm text-cyan-300 hover:text-cyan-200 hover:underline">
            <ArrowLeft className="h-4 w-4" />
            Volver a login
          </Link>
        </div>
      </div>
    </div>
  )
}

