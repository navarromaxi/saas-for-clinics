"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import Link from "next/link"
import { Activity, ArrowRight, ShieldCheck, Stethoscope, Zap } from "lucide-react"
import { Space_Grotesk } from "next/font/google"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { ClinicProvider, useClinic } from "@/lib/store"
import { toast } from "sonner"

const spaceGrotesk = Space_Grotesk({ subsets: ["latin"] })

function LoginForm() {
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [loading, setLoading] = useState(false)
  const { login } = useClinic()
  const router = useRouter()

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    const result = await login(email, password)
    setLoading(false)

    if (!result.ok) {
      toast.error(result.error ?? "No se pudo iniciar sesion")
      return
    }

    toast.success("Sesion iniciada correctamente")
    router.push("/dashboard")
  }

  return (
    <div className={`${spaceGrotesk.className} relative min-h-screen overflow-hidden bg-slate-950 text-slate-100`}>
      <div className="pointer-events-none absolute inset-0">
        <div className="absolute -left-24 top-[-120px] h-80 w-80 rounded-full bg-cyan-500/25 blur-3xl" />
        <div className="absolute -right-20 bottom-[-140px] h-96 w-96 rounded-full bg-emerald-500/20 blur-3xl" />
        <div className="absolute inset-0 bg-[linear-gradient(to_right,rgba(148,163,184,0.08)_1px,transparent_1px),linear-gradient(to_bottom,rgba(148,163,184,0.08)_1px,transparent_1px)] bg-[size:44px_44px]" />
      </div>

      <div className="relative mx-auto flex min-h-screen w-full max-w-6xl items-center px-4 py-10 sm:px-8">
        <div className="grid w-full gap-6 rounded-3xl border border-white/10 bg-slate-900/60 p-3 shadow-2xl backdrop-blur md:grid-cols-[1.1fr_0.9fr] md:p-5">
          <section className="relative overflow-hidden rounded-2xl border border-white/10 bg-gradient-to-br from-cyan-500/20 via-slate-900/40 to-emerald-500/20 p-6 sm:p-8">
            <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-cyan-300/30 bg-cyan-400/10 px-3 py-1 text-xs text-cyan-100">
              <Zap className="h-3.5 w-3.5" />
              Plataforma para fisioterapia moderna
            </div>
            <h1 className="text-3xl font-bold tracking-tight text-white sm:text-4xl">
              ForClinicsApp
            </h1>
            <p className="mt-3 max-w-lg text-sm text-slate-200 sm:text-base">
              Gestiona pacientes, sesiones, cobros e historial clinico en un mismo flujo de trabajo.
            </p>

            <div className="mt-8 space-y-3">
              <div className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/5 p-3">
                <ShieldCheck className="h-5 w-5 text-cyan-300" />
                <span className="text-sm text-slate-100">Datos centralizados y ordenados por paciente</span>
              </div>
              <div className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/5 p-3">
                <Stethoscope className="h-5 w-5 text-emerald-300" />
                <span className="text-sm text-slate-100">Seguimiento clinico claro en cada sesion</span>
              </div>
            </div>
          </section>

          <section className="rounded-2xl border border-white/10 bg-slate-950/70 p-5 sm:p-7">
            <div className="mb-6">
              <div className="mb-4 inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-cyan-400 to-emerald-400 text-slate-950 shadow-lg shadow-cyan-500/25">
                <Activity className="h-6 w-6" />
              </div>
              <h2 className="text-2xl font-bold text-white">Iniciar sesion</h2>
              <p className="mt-1 text-sm text-slate-300">
                Accede al panel para gestionar tu clinica.
              </p>
            </div>

            <form onSubmit={handleSubmit} className="flex flex-col gap-4">
              <div className="flex flex-col gap-2">
                <Label htmlFor="email" className="text-slate-200">Correo electronico</Label>
                <Input
                  id="email"
                  type="email"
                  placeholder="tu@clinica.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="border-slate-700 bg-slate-900/80 text-slate-100 placeholder:text-slate-500 focus-visible:ring-cyan-300"
                  required
                />
              </div>

              <div className="flex flex-col gap-2">
                <Label htmlFor="password" className="text-slate-200">Contrasena</Label>
                <Input
                  id="password"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="border-slate-700 bg-slate-900/80 text-slate-100 placeholder:text-slate-500 focus-visible:ring-cyan-300"
                  required
                />
              </div>

              <Button
                type="submit"
                className="mt-2 h-11 w-full bg-gradient-to-r from-cyan-400 to-emerald-400 text-slate-950 hover:from-cyan-300 hover:to-emerald-300"
                disabled={loading}
              >
                {loading ? "Ingresando..." : "Entrar a ForClinicsApp"}
                {!loading && <ArrowRight className="ml-2 h-4 w-4" />}
              </Button>

              <p className="text-center text-xs text-slate-400">Accede con un usuario registrado en Supabase Auth.</p>
              <p className="text-center text-xs">
                <Link href="/forgot-password" className="text-cyan-300 hover:text-cyan-200 hover:underline">
                  Olvide mi contrasena
                </Link>
              </p>
            </form>
          </section>
        </div>
      </div>
    </div>
  )
}

export default function LoginPage() {
  return (
    <ClinicProvider>
      <LoginForm />
    </ClinicProvider>
  )
}
