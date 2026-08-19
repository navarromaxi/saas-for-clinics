"use client"

import { FormEvent, useState } from "react"
import { CheckCircle2, Loader2, ScanLine } from "lucide-react"
import { KioskScreen } from "@/components/kiosco/kiosk-screen"

export default function KioscoPage({ params }: { params: Promise<{ clinicId: string }> }) {
  const [cedula, setCedula] = useState("")
  const [message, setMessage] = useState("")
  const [error, setError] = useState("")
  const [loading, setLoading] = useState(false)
  return <KioskScreen params={params} />

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const normalized = cedula.replace(/\D/g, "")
    if (!normalized) return
    setLoading(true); setMessage(""); setError("")
    try {
      const { clinicId } = await params
      const response = await fetch(`/api/kiosk-check-in/${clinicId}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ cedula: normalized }) })
      const payload = await response.json().catch(() => null)
      if (!response.ok || payload?.error) throw new Error(payload?.error)
      setMessage(payload?.message ?? "¡Bienvenido/a! Tu llegada fue registrada.")
      setCedula("")
      window.setTimeout(() => setMessage(""), 5000)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "No se pudo registrar la llegada. Consultá en recepción.")
      setCedula("")
      window.setTimeout(() => setError(""), 5000)
    } finally { setLoading(false) }
  }

  return <main className="grid min-h-screen place-items-center bg-gradient-to-b from-teal-50 to-white p-5"><section className="w-full max-w-xl rounded-3xl border bg-white p-7 text-center shadow-xl sm:p-10"><span className="mx-auto grid h-16 w-16 place-items-center rounded-2xl bg-teal-600 text-white"><ScanLine className="h-8 w-8" /></span><p className="mt-6 text-sm font-semibold uppercase tracking-[0.2em] text-teal-700">Registro de llegada</p><h1 className="mt-2 text-3xl font-bold text-slate-950">Bienvenido/a</h1><p className="mt-3 text-slate-600">Ingresá tu cédula para registrar tu llegada.</p><form onSubmit={submit} className="mt-8 space-y-4"><input autoFocus inputMode="numeric" autoComplete="off" value={cedula} onChange={(event) => setCedula(event.target.value.replace(/\D/g, "").slice(0, 12))} className="h-20 w-full rounded-2xl border border-slate-300 text-center text-3xl font-semibold tracking-[0.25em] outline-none focus:border-teal-600 focus:ring-4 focus:ring-teal-100" placeholder="00000000" /><button disabled={loading || !cedula} className="flex h-14 w-full items-center justify-center rounded-2xl bg-teal-600 font-semibold text-white transition hover:bg-teal-700 disabled:bg-teal-300">{loading ? <Loader2 className="animate-spin" /> : "Registrar llegada"}</button></form>{message && <p className="mt-6 flex items-center justify-center gap-2 rounded-xl bg-emerald-50 p-4 font-medium text-emerald-900"><CheckCircle2 className="h-5 w-5" />{message}</p>}{error && <p className="mt-6 rounded-xl bg-rose-50 p-4 text-sm font-medium text-rose-900">{error}</p>}<p className="mt-6 text-xs text-slate-400">Si necesitás ayuda, consultá con recepción.</p></section></main>
}
