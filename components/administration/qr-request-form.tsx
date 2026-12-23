"use client"

import { useEffect, useRef, useState, type FormEvent } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"

type Catalog = { name: string; transferInstructions: string; plans: { id: string; name: string; price: number; session_count: number | null }[]; branches: { id: string; name: string }[] }
const selectClass = "h-10 w-full rounded-md border bg-background px-3 text-sm"
export function QrRequestForm({ clinicId, kind }: { clinicId: string; kind: "enrollment" | "payment" }) {
  const [catalog, setCatalog] = useState<Catalog | null>(null)
  const [error, setError] = useState("")
  const [busy, setBusy] = useState(false)
  const [sent, setSent] = useState(false)
  const [planId, setPlanId] = useState("")
  const [method, setMethod] = useState("efectivo")
  const id = useRef("")
  useEffect(() => {
    let active = true
    fetch(`/api/clinic-qr/${clinicId}?kind=${kind}`, { cache: "no-store" }).then(async response => {
      const data = await response.json()
      if (!response.ok) throw new Error(data.error)
      if (active) { setCatalog(data); setPlanId(data.plans[0]?.id ?? "") }
    }).catch(e => { if (active) setError(e.message) })
    return () => { active = false }
  }, [clinicId, kind])
  const plan = catalog?.plans.find(p => p.id === planId)
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!plan || busy) return
    setBusy(true); setError("")
    try {
      const form = new FormData(event.currentTarget)
      const value = (name: string) => String(form.get(name) ?? "")
      if (!id.current) id.current = crypto.randomUUID()
      const payload = { id: id.current, kind, branchId: value("branchId"), planId, expectedAmount: Number(plan.price), document: value("document"), firstName: value("firstName"), lastName: value("lastName"), phone: value("phone"), email: value("email"), dateOfBirth: value("dateOfBirth"), gender: value("gender") || "otro", method, cardType: method === "tarjeta" ? value("cardType") : "", cardBrand: method === "tarjeta" ? value("cardBrand") : "", website: value("website") }
      const body = new FormData()
      body.set("payload", JSON.stringify(payload))
      const receipt = form.get("receipt")
      if (receipt instanceof File && receipt.size) {
        if (receipt.size > 4194304) throw new Error("El comprobante debe pesar hasta 4 MB")
        body.set("receipt", receipt)
      }
      const response = await fetch(`/api/clinic-qr/${clinicId}`, { method: "POST", body })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error)
      setSent(true)
    } catch (e) { setError(e instanceof Error ? e.message : "No se pudo enviar la solicitud") }
    finally { setBusy(false) }
  }
  return <main className="min-h-screen bg-muted/30 px-4 py-10"><Card className="mx-auto max-w-xl">
    <CardHeader><p className="text-sm text-muted-foreground">{catalog?.name ?? "Clínica"}</p><CardTitle>{kind === "enrollment" ? "Inscripción de paciente" : "Nueva compra o renovación"}</CardTitle></CardHeader>
    <CardContent>
      {error && <p role="alert" className="mb-4 rounded-md bg-destructive/10 p-3 text-destructive">{error}</p>}
      {sent ? <div role="status" className="space-y-3"><h2 className="text-lg font-semibold">Solicitud recibida</h2><p>Recepción revisará tus datos y el cobro. La compra queda pendiente de aprobación.</p></div> : !catalog ? <p>{error ? "Contactá a recepción si necesitás ayuda." : "Cargando formulario…"}</p> : !catalog.plans.length || !catalog.branches.length ? <p>Por el momento no hay planes o sucursales disponibles. Contactá a recepción.</p> : <form onSubmit={submit} className="space-y-4">
        <p className="text-sm text-muted-foreground">{kind === "enrollment" ? "Completá tus datos para que recepción revise el alta y la compra." : "Usá el documento con el que estás registrado. Cada cuponera nueva mantiene separado el historial de las anteriores."}</p>
        <label className="block space-y-1">Sucursal<select name="branchId" required className={selectClass}>{catalog.branches.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}</select></label>
        <div className="grid gap-4 sm:grid-cols-2"><label>Nombre<Input name="firstName" autoComplete="given-name" required maxLength={100} /></label><label>Apellido<Input name="lastName" autoComplete="family-name" required maxLength={100} /></label></div>
        <label className="block">Cédula o documento<Input name="document" required minLength={4} maxLength={30} /></label>
        <label className="block">Teléfono<Input name="phone" type="tel" autoComplete="tel" required minLength={7} maxLength={30} /></label>
        <label className="block">Email (opcional)<Input name="email" type="email" autoComplete="email" maxLength={200} /></label>
        {kind === "enrollment" && <div className="grid gap-4 sm:grid-cols-2"><label>Fecha de nacimiento<Input name="dateOfBirth" type="date" required /></label><label>Género<select name="gender" className={selectClass} defaultValue="otro"><option value="otro">Otro / sin especificar</option><option value="femenino">Femenino</option><option value="masculino">Masculino</option></select></label></div>}
        <label className="block">Plan<select required value={planId} onChange={e => setPlanId(e.target.value)} className={selectClass}>{catalog.plans.map(p => <option key={p.id} value={p.id}>{p.name}{p.session_count ? ` · ${p.session_count} sesiones` : ""}</option>)}</select></label>
        <p className="rounded-md bg-primary/10 p-3 font-semibold">Importe total: ${Number(plan?.price ?? 0).toLocaleString("es-UY", { minimumFractionDigits: 2 })}</p>
        <label className="block">Forma de pago<select value={method} onChange={e => setMethod(e.target.value)} className={selectClass}><option value="efectivo">Efectivo en recepción</option><option value="transferencia">Transferencia</option><option value="tarjeta">Tarjeta en el POS de recepción</option></select></label>
        {method === "tarjeta" && <div className="grid gap-4 sm:grid-cols-2"><label>Tipo<select name="cardType" className={selectClass}><option value="debito">Débito</option><option value="credito">Crédito</option></select></label><label>Marca<Input name="cardBrand" required maxLength={40} placeholder="Ej.: Visa" /></label></div>}
        {method === "transferencia" && <p className="whitespace-pre-wrap rounded-md bg-muted p-3 text-sm">{catalog.transferInstructions || "Consultá los datos de transferencia en recepción."}</p>}
        <label className="block">Comprobante {method === "transferencia" ? "(obligatorio)" : "(opcional)"}<Input key={method} name="receipt" type="file" accept="image/jpeg,image/png,image/webp,application/pdf" required={method === "transferencia"} /><span className="text-xs text-muted-foreground">JPG, PNG, WebP o PDF. Hasta 4 MB.</span></label>
        <div hidden aria-hidden="true"><label>Sitio web<input name="website" tabIndex={-1} autoComplete="off" /></label></div>
        <label className="flex gap-2 text-sm"><input type="checkbox" required />Confirmo los datos y entiendo que recepción debe verificar el cobro y aprobar la solicitud.</label>
        <Button type="submit" className="w-full" disabled={busy}>{busy ? "Enviando…" : "Enviar solicitud"}</Button>
      </form>}
    </CardContent>
  </Card></main>
}
