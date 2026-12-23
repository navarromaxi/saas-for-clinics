"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import Image from "next/image"
import QRCode from "qrcode"
import { toast } from "sonner"
import { useClinic } from "@/lib/store"
import { getSupabaseClient } from "@/lib/supabase/client"
import { alertLabels, clinicDate, defaultTemplates, renderAlert, whatsappPhone, type AlertKind, type ClinicAlert } from "@/lib/clinic-administration"
import { PageHeader } from "@/components/shared/page-header"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"

type Settings = { enrollment_enabled: boolean; payments_enabled: boolean; plan_ids: string[]; transfer_instructions: string; templates: Record<AlertKind, string> }
type QrRequest = { id: string; kind: string; first_name: string; last_name: string; document: string; phone: string; email: string; plan_name: string; session_count: number | null; amount: number; method: string; card_type: string | null; card_brand: string | null; receipt_path: string | null; status: string; created_at: string; review_note: string | null; branch_id: string; patient_id: string | null }
const emptySettings: Settings = { enrollment_enabled: false, payments_enabled: false, plan_ids: [], transfer_instructions: "", templates: defaultTemplates }
const selectClass = "h-10 rounded-md border bg-background px-3 text-sm"

async function callApi(clinicId: string, query = "", payload?: unknown) {
  const { data } = await getSupabaseClient().auth.getSession()
  if (!data.session) throw new Error("Iniciá sesión para usar Administración")
  const response = await fetch(`/api/clinic-administration/${clinicId}${query}`, {
    method: payload ? "POST" : "GET", cache: "no-store",
    headers: { Authorization: `Bearer ${data.session.access_token}`, ...(payload ? { "Content-Type": "application/json" } : {}) },
    body: payload ? JSON.stringify(payload) : undefined,
  })
  const result = await response.json()
  if (!response.ok) throw new Error(result.error ?? "No se pudo completar la operación")
  return result
}
function errorMessage(error: unknown) { return error instanceof Error ? error.message : "No se pudo completar la operación" }

function QrLink({ path, title, enabled }: { path: string; title: string; enabled: boolean }) {
  const [image, setImage] = useState("")
  const [url, setUrl] = useState("")
  useEffect(() => {
    let active = true
    const link = `${window.location.origin}${path}`
    QRCode.toDataURL(link, { width: 320, margin: 2, errorCorrectionLevel: "M" }).then(value => { if (active) { setImage(value); setUrl(link) } }).catch(() => toast.error("No se pudo generar el QR"))
    return () => { active = false }
  }, [path])
  return <div className="rounded-lg border p-4"><h3 className="font-semibold">{title}</h3><p className="text-sm text-muted-foreground">{enabled ? "Habilitado" : "Deshabilitado"}</p>{image && <Image unoptimized src={image} alt={`QR de ${title}`} width={180} height={180} />}{url && <a href={url} target="_blank" rel="noopener noreferrer" className="block break-all text-sm underline">Abrir formulario</a>}{image && <a href={image} download={`${title}.png`} className="mt-2 inline-block text-sm underline">Descargar QR</a>}</div>
}

function RequestCard({ request, clinicId, branches, onReviewed }: { request: QrRequest; clinicId: string; branches: { id: string; name: string }[]; onReviewed: () => void }) {
  const [date, setDate] = useState(clinicDate())
  const [note, setNote] = useState("")
  const [verified, setVerified] = useState(false)
  const [busy, setBusy] = useState(false)
  async function review(approve: boolean) {
    if (busy) return
    setBusy(true)
    try {
      await callApi(clinicId, "", { action: "review", id: request.id, approve, date, note })
      toast.success(approve ? "Solicitud aprobada y pago registrado" : "Solicitud rechazada")
      onReviewed()
    } catch (e) { toast.error(errorMessage(e)) }
    finally { setBusy(false) }
  }
  async function receipt() {
    const tab = window.open("about:blank", "_blank")
    if (tab) tab.opener = null
    try {
      const data = await callApi(clinicId, "", { action: "receipt", id: request.id })
      if (tab) tab.location.href = data.url
      else toast.error("Permití ventanas emergentes para abrir el comprobante")
    } catch (e) { tab?.close(); toast.error(errorMessage(e)) }
  }
  return <Card><CardContent className="space-y-3 pt-5">
    <div className="flex flex-wrap justify-between gap-2"><h3 className="font-semibold">{request.first_name} {request.last_name}</h3><span className="text-sm">{request.kind === "enrollment" ? "Alta de paciente" : "Compra / renovación"}</span></div>
    <p className="text-sm">Documento: {request.document} · Tel.: {request.phone}{request.email ? ` · ${request.email}` : ""}</p>
    <p>{request.plan_name}{request.session_count ? ` · ${request.session_count} sesiones` : ""} · <strong>${Number(request.amount).toLocaleString("es-UY", { minimumFractionDigits: 2 })}</strong></p>
    <p className="text-sm text-muted-foreground">{branches.find(b => b.id === request.branch_id)?.name ?? "Sucursal"} · {request.method} {request.card_type ?? ""} {request.card_brand ?? ""} · {new Date(request.created_at).toLocaleString("es-UY")}</p>
    {request.receipt_path && <Button variant="outline" onClick={receipt}>Ver comprobante</Button>}
    {request.status === "pending" ? <>
      <label className="block text-sm">Fecha real de cobro<Input type="date" value={date} max={clinicDate()} onChange={e => setDate(e.target.value)} /></label>
      <label className="block text-sm">Nota de revisión (obligatoria para rechazar)<Textarea value={note} maxLength={1000} onChange={e => setNote(e.target.value)} /></label>
      <label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={verified} onChange={e => setVerified(e.target.checked)} />Verifiqué la identidad del paciente, el plan y que se cobró el importe completo. Para pagos existentes, cotejé el documento en Pacientes.</label>
      <div className="flex gap-2"><Button disabled={busy || !verified || !date} onClick={() => review(true)}>Aprobar</Button><Button variant="outline" disabled={busy || !note.trim()} onClick={() => review(false)}>Rechazar</Button></div>
    </> : <p className="text-sm">{request.status === "approved" ? "Aprobada" : "Rechazada"}{request.review_note ? ` · ${request.review_note}` : ""}{request.patient_id && <> · <a className="underline" href={`/pacientes/${request.patient_id}`}>Ver paciente</a></>}</p>}
  </CardContent></Card>
}

export function AdministrationPanel() {
  const { clinic, billingPlans, branches, refreshAdministrationData } = useClinic()
  const [settings, setSettings] = useState<Settings>(emptySettings)
  const [saved, setSaved] = useState<Settings>(emptySettings)
  const [ready, setReady] = useState(false)
  const [error, setError] = useState("")
  const [saving, setSaving] = useState(false)
  const [requests, setRequests] = useState<QrRequest[]>([])
  const [status, setStatus] = useState("pending")
  const [offset, setOffset] = useState(0)
  const [total, setTotal] = useState(0)
  const [alerts, setAlerts] = useState<ClinicAlert[]>([])
  const [contacts, setContacts] = useState<Record<string, string>>({})
  const [alertKind, setAlertKind] = useState<AlertKind>("sessions")
  const [contacted, setContacted] = useState(false)
  const [search, setSearch] = useState("")
  const [limit, setLimit] = useState(25)
  const [contactBusy, setContactBusy] = useState("")
  const [alertsError, setAlertsError] = useState("")
  const initializedClinic = useRef("")
  const dirty = JSON.stringify(settings) !== JSON.stringify(saved)
  const load = useCallback(async (loadSettings = false) => {
    try {
      const data = await callApi(clinic.id, `?status=${status}&offset=${offset}`)
      if (loadSettings || initializedClinic.current !== clinic.id) {
        const value = data.settings ? { enrollment_enabled: data.settings.enrollment_enabled, payments_enabled: data.settings.payments_enabled, plan_ids: data.settings.plan_ids, transfer_instructions: data.settings.transfer_instructions, templates: { ...defaultTemplates, ...data.settings.templates } } : emptySettings
        setSettings(value); setSaved(value); initializedClinic.current = clinic.id
      }
      setRequests(data.requests); setTotal(data.total); setReady(true); setError("")
    } catch (e) { setError(errorMessage(e)) }
  }, [clinic.id, status, offset])
  useEffect(() => { void load() }, [load])
  async function loadAlerts() {
    try {
      const data = await callApi(clinic.id, "?mode=alerts")
      setAlerts(data.alerts)
      setContacts(Object.fromEntries(data.contacts.map((c: { alert_key: string; contacted_at: string }) => [c.alert_key, c.contacted_at])))
      setAlertsError("")
    } catch (e) { setAlertsError(errorMessage(e)) }
  }
  async function save() {
    setSaving(true)
    try { await callApi(clinic.id, "", { action: "settings", ...settings }); setSaved(settings); toast.success("Configuración guardada") }
    catch (e) { toast.error(errorMessage(e)) }
    finally { setSaving(false) }
  }
  async function openWhatsapp(alert: ClinicAlert) {
    const phone = whatsappPhone(alert.phone)
    if (!phone || dirty || contactBusy) return
    const text = renderAlert(saved.templates[alert.kind], alert.values)
    const tab = window.open("about:blank", "_blank")
    if (!tab) { toast.error("Permití ventanas emergentes para abrir WhatsApp"); return }
    tab.opener = null
    tab.location.href = `https://wa.me/${phone}?text=${encodeURIComponent(text)}`
    // Marking is explicit: opening WhatsApp does not prove the message was sent.
    setContactBusy(alert.key)
    try {
      const { timestamp } = await callApi(clinic.id, "", { action: "contact", key: alert.key, undo: false })
      setContacts(prev => ({ ...prev, [alert.key]: timestamp }))
      toast.success("Contacto registrado. Confirmá el envío en WhatsApp.", { duration: 10000, action: { label: "Deshacer", onClick: () => {
        void callApi(clinic.id, "", { action: "contact", key: alert.key, undo: true, timestamp }).then(() => { setContacts(prev => { const next = { ...prev }; delete next[alert.key]; return next }) }).catch(e => toast.error(errorMessage(e)))
      } } })
    } catch (e) { toast.error(`WhatsApp se abrió, pero no se pudo registrar el contacto: ${errorMessage(e)}`) }
    finally { setContactBusy("") }
  }
  const filteredAlerts = alerts.filter(a => a.kind === alertKind && Boolean(contacts[a.key]) === contacted && `${a.name} ${a.phone}`.toLowerCase().includes(search.toLowerCase()))
  return <div className="space-y-6">
    <PageHeader title="Administración" description="Inscripciones, compras por QR y seguimiento de pacientes." />
    {error && <div role="alert" className="rounded-lg border border-destructive/40 p-4"><p>{error}</p><p className="mt-2 text-sm">Si es la primera instalación, aplicá la migración de Administración en Supabase y verificá la configuración del servidor.</p><Button variant="outline" className="mt-2" onClick={() => load(!ready)}>Reintentar</Button></div>}
    {ready && <Tabs defaultValue="requests" onValueChange={value => { if (value === "messages") void loadAlerts() }}>
      <TabsList className="h-auto flex-wrap"><TabsTrigger value="requests">Solicitudes</TabsTrigger><TabsTrigger value="settings">Formularios QR</TabsTrigger><TabsTrigger value="messages">Mensajes de WhatsApp</TabsTrigger></TabsList>
      <TabsContent value="requests" className="space-y-4">
        <div className="flex flex-wrap gap-2"><select aria-label="Estado de solicitudes" className={selectClass} value={status} onChange={e => { setStatus(e.target.value); setOffset(0) }}><option value="pending">Pendientes</option><option value="approved">Aprobadas</option><option value="rejected">Rechazadas</option></select><Button variant="outline" onClick={() => load()}>Actualizar</Button><span className="self-center text-sm">{total} solicitudes</span></div>
        <p className="text-sm text-muted-foreground">Las solicitudes no modifican pacientes ni pagos hasta su aprobación. Se registra el importe completo; las cuponeras anteriores conservan sus sesiones.</p>
        {!requests.length && <p className="py-6 text-muted-foreground">No hay solicitudes en este estado.</p>}
        {requests.map(request => <RequestCard key={request.id} request={request} clinicId={clinic.id} branches={branches} onReviewed={() => { void load(); void refreshAdministrationData().catch(e => toast.error(`La solicitud se guardó, pero no se pudo actualizar el panel: ${errorMessage(e)}. Recargá la página.`)) }} />)}
        <div className="flex gap-2"><Button variant="outline" disabled={offset === 0} onClick={() => setOffset(Math.max(0, offset - 25))}>Anterior</Button><Button variant="outline" disabled={offset + 25 >= total} onClick={() => setOffset(offset + 25)}>Siguiente</Button></div>
      </TabsContent>
      <TabsContent value="settings" className="space-y-4">
        <Card><CardHeader><CardTitle>Configuración de formularios</CardTitle></CardHeader><CardContent className="space-y-4">
          <label className="flex gap-2"><input type="checkbox" checked={settings.enrollment_enabled} onChange={e => setSettings({ ...settings, enrollment_enabled: e.target.checked })} />Habilitar inscripción de pacientes</label>
          <label className="flex gap-2"><input type="checkbox" checked={settings.payments_enabled} onChange={e => setSettings({ ...settings, payments_enabled: e.target.checked })} />Habilitar compras y renovaciones</label>
          <fieldset className="space-y-2"><legend className="mb-2 font-medium">Planes ofrecidos en ambos formularios</legend>{billingPlans.filter(p => p.isActive).map(p => <label key={p.id} className="flex gap-2"><input type="checkbox" checked={settings.plan_ids.includes(p.id)} onChange={e => setSettings({ ...settings, plan_ids: e.target.checked ? [...settings.plan_ids, p.id] : settings.plan_ids.filter(id => id !== p.id) })} />{p.name} · ${p.price}</label>)}{!billingPlans.some(p => p.isActive) && <p>Primero creá un plan activo en Planes.</p>}</fieldset>
          <label className="block">Instrucciones de transferencia<Textarea maxLength={4000} value={settings.transfer_instructions} onChange={e => setSettings({ ...settings, transfer_instructions: e.target.value })} /></label>
          <Button disabled={saving || !dirty} onClick={save}>{saving ? "Guardando…" : "Guardar configuración"}</Button>
        </CardContent></Card>
        <p className="text-sm text-muted-foreground">Descargá los QR desde el dominio publicado antes de imprimirlos. Un QR creado en localhost solo sirve en ese entorno.</p>
        <div className="grid gap-4 md:grid-cols-2"><QrLink path={`/alta-paciente/${clinic.id}`} title="Inscripción de pacientes" enabled={saved.enrollment_enabled} /><QrLink path={`/nuevo-pago/${clinic.id}`} title="Compras y renovaciones" enabled={saved.payments_enabled} /></div>
      </TabsContent>
      <TabsContent value="messages" className="space-y-4">
        <p className="text-sm text-muted-foreground">WhatsApp se abre con el mensaje preparado; el envío es manual. Revisá las solicitudes pendientes antes de reclamar un pago. Los próximos turnos incluyen hoy y mañana.</p>
        <select aria-label="Tipo de alerta" className={selectClass} value={alertKind} onChange={e => { setAlertKind(e.target.value as AlertKind); setLimit(25) }}>{Object.entries(alertLabels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select>
        <label className="block">Plantilla<Textarea maxLength={2000} rows={4} value={settings.templates[alertKind]} onChange={e => setSettings({ ...settings, templates: { ...settings.templates, [alertKind]: e.target.value } })} /></label>
        <p className="text-xs text-muted-foreground">Variables: {"{nombre}, {clinica}"}{alertKind === "sessions" ? ", {sesiones}" : alertKind === "debt" ? ", {importe}" : ", {fecha}, {hora}"}</p>
        <Button disabled={saving || !dirty} onClick={save}>Guardar cambios</Button>
        {dirty && <p className="text-sm">Guardá los cambios antes de abrir WhatsApp.</p>}
        <div className="flex flex-wrap gap-2"><Input aria-label="Buscar paciente" className="max-w-sm" placeholder="Buscar por nombre o teléfono" value={search} onChange={e => { setSearch(e.target.value); setLimit(25) }} /><select aria-label="Estado del contacto" className={selectClass} value={String(contacted)} onChange={e => { setContacted(e.target.value === "true"); setLimit(25) }}><option value="false">Sin contactar</option><option value="true">Ya contactados</option></select><Button variant="outline" onClick={loadAlerts}>Actualizar</Button></div>
        {alertsError && <p role="alert" className="text-destructive">{alertsError}</p>}
        {!alertsError && !filteredAlerts.length && <p className="py-4 text-muted-foreground">No hay pacientes para este filtro.</p>}
        {filteredAlerts.slice(0, limit).map(alert => <Card key={alert.key}><CardContent className="space-y-2 pt-4"><p className="font-semibold">{alert.name}</p><p className="whitespace-pre-wrap text-sm">{renderAlert(settings.templates[alert.kind], alert.values)}</p><p className="text-sm text-muted-foreground">{alert.phone || "Sin teléfono"}</p><Button disabled={dirty || Boolean(contactBusy) || !whatsappPhone(alert.phone)} onClick={() => openWhatsapp(alert)}>Abrir WhatsApp y registrar contacto</Button>{!whatsappPhone(alert.phone) && <p className="text-sm text-destructive">Corregí el teléfono en la ficha del paciente.</p>}</CardContent></Card>)}
        {filteredAlerts.length > limit && <Button variant="outline" onClick={() => setLimit(limit + 25)}>Mostrar más</Button>}
      </TabsContent>
    </Tabs>}
  </div>
}
