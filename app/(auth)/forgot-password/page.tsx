"use client"

import { useState } from "react"
import Link from "next/link"
import { ArrowLeft, Mail } from "lucide-react"
import { Space_Grotesk } from "next/font/google"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { toast } from "sonner"
import { getSupabaseClient, isSupabaseConfigured } from "@/lib/supabase/client"

const spaceGrotesk = Space_Grotesk({ subsets: ["latin"] })

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("")
  const [loading, setLoading] = useState(false)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!isSupabaseConfigured()) {
      toast.error("Supabase no esta configurado")
      return
    }

    try {
      setLoading(true)
      const supabase = getSupabaseClient()
      const redirectTo = `${window.location.origin}/reset-password`
      const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo })
      if (error) {
        toast.error(error.message)
        return
      }
      toast.success("Te enviamos un email para restablecer la contrasena")
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo enviar el email")
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className={`${spaceGrotesk.className} flex min-h-screen items-center justify-center bg-slate-950 px-4 py-10`}>
      <div className="w-full max-w-md rounded-2xl border border-white/10 bg-slate-900/70 p-6 backdrop-blur">
        <div className="mb-6">
          <h1 className="text-xl font-semibold text-white">Recuperar contrasena</h1>
          <p className="mt-1 text-sm text-slate-300">Ingresa tu correo y te enviaremos un enlace para resetearla.</p>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <div className="flex flex-col gap-2">
            <Label htmlFor="email" className="text-slate-200">Correo electronico</Label>
            <Input
              id="email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              className="border-slate-700 bg-slate-900/80 text-slate-100 placeholder:text-slate-500"
              placeholder="tu@clinica.com"
            />
          </div>
          <Button type="submit" disabled={loading} className="bg-cyan-400 text-slate-950 hover:bg-cyan-300">
            <Mail className="mr-2 h-4 w-4" />
            {loading ? "Enviando..." : "Enviar enlace"}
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

