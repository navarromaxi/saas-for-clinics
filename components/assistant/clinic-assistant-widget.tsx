"use client"

import { useEffect, useRef, useState } from "react"
import { getSupabaseClient } from "@/lib/supabase/client"
import { useClinic } from "@/lib/store"

type Turn = { role: "user" | "assistant"; text: string }
type Row = { id: number; kind: "user" | "assistant" | "err" | "hint"; text: string; token?: string; done?: boolean; next?: boolean }
const intro = (clinical: boolean) => "Preguntame lo que necesites del sistema. Por ejemplo: «¿qué turnos hay mañana?», «¿quién debe plata?», «¿cuánto cobramos este mes?» o «resumen de Ana Pérez». También puedo cargar: crear y editar pacientes, agendar y mover turnos, registrar pagos, sesiones y gastos, y manejar reservas online y lista de espera (siempre te muestro un resumen y guardo solo si apretás Confirmar). " + (clinical ? "También puedo consultar datos clínicos, actualizarlos y registrar sesiones ya realizadas." : "No veo datos clínicos.")

const MAX_SECONDS = 180
async function voiceCall(clinicId: string, body: FormData | { save: { id: string; patientId: string; transcript: string; asSession?: boolean } }) {
  const { data } = await getSupabaseClient().auth.getSession()
  if (!data.session) throw new Error("Iniciá sesión para usar el asistente.")
  const form = body instanceof FormData
  const response = await fetch(`/api/clinic-assistant/${clinicId}/voice`, { method: "POST", headers: { Authorization: `Bearer ${data.session.access_token}`, ...(form ? {} : { "Content-Type": "application/json" }) }, body: form ? body : JSON.stringify(body) })
  const out = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(out.error || "No se pudo completar la operación.")
  return out
}
const plain = (v: string) => v.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
/** Si el dictado nombra a un único paciente (apellido completo y el comienzo del nombre), lo sugiere; si hay duda, no elige. */
function guessPatient(transcript: string, patients: { id: string; firstName: string; lastName: string }[]) {
  const words = plain(transcript).split(/[^a-z0-9ñ]+/).filter(Boolean)
  const hits = patients.filter((p) => {
    const last = plain(p.lastName).split(/\s+/).filter((w) => w.length >= 3), first = plain(p.firstName).split(/\s+/).filter((w) => w.length >= 3)
    return last.length > 0 && first.length > 0 && last.every((w) => words.includes(w)) && words.some((w) => w.length >= 3 && first.some((f) => f.startsWith(w.slice(0, 3)) && (f.startsWith(w) || w.startsWith(f.slice(0, 4)))))
  })
  return hits.length === 1 ? hits[0] : null
}
type Draft = { id: string; text: string; audioUrl: string; patientId: string; query: string }

async function call(clinicId: string, init?: { messages: Turn[] } | { confirm: string }) {
  const { data } = await getSupabaseClient().auth.getSession()
  if (!data.session) throw new Error("Iniciá sesión para usar el asistente.")
  const response = await fetch(`/api/clinic-assistant/${clinicId}`, {
    method: init ? "POST" : "GET",
    headers: { Authorization: `Bearer ${data.session.access_token}`, ...(init ? { "Content-Type": "application/json" } : {}) },
    body: init ? JSON.stringify(init) : undefined,
  })
  const body = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(body.error || "No se pudo completar la operación.")
  return body
}

/** Botón flotante (movible) con el chat del asistente virtual. Solo aparece si el equipo lo activó para esta clínica. */
export function ClinicAssistantWidget() {
  const { clinic, patients, refreshClinicData } = useClinic()
  const clinicId = clinic.id
  // Se guarda para qué clínica está activado: al cambiar de clínica queda oculto hasta consultar de nuevo.
  const [enabledFor, setEnabledFor] = useState<string | null>(null)
  const enabled = enabledFor === clinicId
  const [voiceOn, setVoiceOn] = useState(false)
  const [rec, setRec] = useState<{ seconds: number } | null>(null)
  const [draft, setDraft] = useState<Draft | null>(null)
  const recorder = useRef<{ mr: MediaRecorder; chunks: Blob[]; stream: MediaStream; timer: ReturnType<typeof setInterval>; seconds: number; cancelled: boolean } | null>(null)
  const [open, setOpen] = useState(false)
  const [pos, setPos] = useState<{ r: number; b: number }>(() => {
    try { const saved = JSON.parse(localStorage.getItem("clinicAssistantFabPos") || "null"); if (saved) return saved } catch { /* posición por defecto */ }
    return { r: 20, b: 20 }
  })
  const [dragging, setDragging] = useState(false)
  const [rows, setRows] = useState<Row[]>([{ id: 0, kind: "hint", text: intro(false) }])
  const [turns, setTurns] = useState<Turn[]>([])
  const [text, setText] = useState("")
  const [busy, setBusy] = useState(false)
  const drag = useRef<{ x: number; y: number; r: number; b: number; moved: boolean } | null>(null)
  const end = useRef<HTMLDivElement>(null)
  const seq = useRef(1)

  useEffect(() => {
    let live = true
    call(clinicId).then((d) => { if (live) { setEnabledFor(d.enabled === true ? clinicId : null); setVoiceOn(d.voice === true); setRows((prev) => prev.map((r) => (r.id === 0 ? { ...r, text: intro(d.voice === true) } : r))) } }).catch(() => { /* sin sesión o apagado: queda oculto */ })
    return () => { live = false }
  }, [clinicId])
  useEffect(() => { end.current?.scrollIntoView({ block: "end" }) }, [rows, open])

  if (!enabled) return null
  const add = (kind: Row["kind"], t: string, token?: string) => setRows((prev) => [...prev, { id: seq.current++, kind, text: t, token }])
  const settle = (id: number) => setRows((prev) => prev.map((r) => (r.id === id ? { ...r, done: true } : r)))
  const clamp = (r: number, b: number) => ({ r: Math.max(4, Math.min(window.innerWidth - 190, r)), b: Math.max(4, Math.min(window.innerHeight - 56, b)) })

  const send = async (override?: string) => {
    const t = (override ?? text).trim()
    if (!t || busy) return
    if (override === undefined) setText("")
    setBusy(true)
    const next = [...turns, { role: "user" as const, text: t }]
    setTurns(next); add("user", t)
    try {
      const r = await call(clinicId, { messages: next.slice(-20) })
      if (r.pendings?.length) {
        // Varias acciones en un mismo pedido: cada una con su resumen y su Confirmar.
        const lines = r.pendings.map((x: { message: string }) => x.message).join("\n\n")
        setTurns([...next, { role: "assistant", text: `${r.lead ? `${r.message}\n\n` : ""}${lines}` }])
        if (r.lead) add("assistant", r.message)
        for (const x of r.pendings as { message: string; token: string }[]) add("assistant", x.message, x.token)
      } else { setTurns([...next, { role: "assistant", text: r.message }]); add("assistant", r.message, r.pending?.token) }
    } catch (e: any) { add("err", e.message) }
    setBusy(false)
  }

  const stopRecording = (cancel = false) => {
    const r = recorder.current
    if (!r) return
    r.cancelled = cancel; clearInterval(r.timer)
    if (r.mr.state !== "inactive") r.mr.stop()
  }
  const startRecording = async () => {
    if (busy || rec || draft) return
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") { add("err", "Este navegador no permite grabar audio. Probá con Chrome o Edge actualizado."); return }
    let stream: MediaStream
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }) } catch { add("err", "No pude usar el micrófono. Permitilo en el candado de la barra de direcciones y probá de nuevo."); return }
    const mimeType = ["audio/webm;codecs=opus", "audio/mp4", "audio/ogg;codecs=opus"].find((m) => MediaRecorder.isTypeSupported(m))
    const mr = new MediaRecorder(stream, { ...(mimeType ? { mimeType } : {}), audioBitsPerSecond: 32000 })
    const state = { mr, chunks: [] as Blob[], stream, seconds: 0, cancelled: false, timer: setInterval(() => {
      state.seconds += 1; setRec({ seconds: state.seconds })
      if (state.seconds >= MAX_SECONDS) stopRecording()
    }, 1000) }
    recorder.current = state
    mr.ondataavailable = (e) => { if (e.data.size) state.chunks.push(e.data) }
    mr.onstop = () => {
      stream.getTracks().forEach((t) => t.stop()); recorder.current = null; setRec(null)
      if (state.cancelled) return
      const blob = new Blob(state.chunks, { type: mr.mimeType || "audio/webm" })
      void (async () => {
        setBusy(true); add("hint", "Transcribiendo el audio…")
        try {
          const form = new FormData(); form.append("audio", blob, "nota"); form.append("seconds", String(Math.max(1, state.seconds)))
          const r = await voiceCall(clinicId, form)
          const guess = guessPatient(r.transcript, patients)
          setDraft({ id: r.id, text: r.transcript, audioUrl: URL.createObjectURL(blob), patientId: guess?.id ?? "", query: guess ? `${guess.firstName} ${guess.lastName}` : "" })
        } catch (e: any) { add("err", e.message) }
        setBusy(false)
      })()
    }
    mr.start(); setRec({ seconds: 0 })
  }
  const closeDraft = () => { if (draft) URL.revokeObjectURL(draft.audioUrl); setDraft(null) }
  const saveDraft = async (asSession: boolean) => {
    if (!draft || busy) return
    if (!draft.patientId) { add("err", "Elegí el paciente antes de guardar."); return }
    setBusy(true)
    try {
      const r = await voiceCall(clinicId, { save: { id: draft.id, patientId: draft.patientId, transcript: draft.text, asSession } })
      const p = patients.find((x) => x.id === draft.patientId)
      const who = p ? `${p.firstName} ${p.lastName}` : "el paciente"
      if (asSession && r.session) { add("assistant", `Listo: quedó como sesión de hoy de ${who} (en Sesiones, con el texto en las notas) y la nota de voz está en su Historia clínica. El audio se conserva 30 días y después se borra; el texto queda.`); void refreshClinicData().catch(() => add("hint", "Se guardó, pero recargá la página (F5) para verlo.")) }
      else if (asSession) add("err", `La nota quedó guardada en la historia de ${who}, pero no pude crear la sesión. Cargala desde Sesiones.`)
      else add("assistant", `Listo: la nota quedó guardada en la historia de ${who}. El audio se conserva 30 días y después se borra; el texto queda.`)
      closeDraft()
    } catch (e: any) { add("err", e.message) }
    setBusy(false)
  }
  // El dictado también sirve para dar órdenes ("agendá un turno para Pedro mañana a las 10"): se manda al chat como si se hubiera escrito.
  const sendAsOrder = async () => {
    if (!draft || busy || !draft.text.trim()) return
    const order = draft.text.trim().slice(0, 3000)
    closeDraft()
    await send(order)
  }
  const matches = draft && draft.query.trim().length >= 2 && !draft.patientId
    ? patients.filter((p) => `${p.firstName} ${p.lastName} ${p.cedula ?? ""}`.toLowerCase().includes(draft.query.trim().toLowerCase())).slice(0, 6) : []

  const confirm = async (row: Row, yes: boolean) => {
    if (!row.token || row.done || busy) return
    settle(row.id)
    if (!yes) { add("hint", "Cancelado: no guardé nada."); setTurns((p) => [...p, { role: "user", text: "Cancelá esa propuesta." }, { role: "assistant", text: "Listo, no guardé nada." }]); return }
    setBusy(true)
    try {
      const r = await call(clinicId, { confirm: row.token })
      setRows((prev) => [...prev, { id: seq.current++, kind: r.ok ? "assistant" : "err", text: r.message, next: r.ok === true }])
      if (r.ok && r.refresh) void refreshClinicData().catch(() => add("hint", "Se guardó, pero no pude actualizar la pantalla: recargá la página (F5)."))
      setTurns((p) => [...p, { role: "user", text: "Confirmé la propuesta." }, { role: "assistant", text: r.message }])
    } catch (e: any) { add("err", e.message) }
    setBusy(false)
  }

  return (
    <>
      {!open && (
        <button type="button" aria-label="Abrir el asistente virtual" style={{ right: pos.r, bottom: pos.b, touchAction: "none" }}
          className={`fixed z-40 select-none rounded-full bg-teal-600 px-5 py-3 text-sm font-semibold text-white shadow-xl hover:bg-teal-700 ${dragging ? "cursor-grabbing opacity-90" : "cursor-grab"}`}
          onPointerDown={(e) => { drag.current = { x: e.clientX, y: e.clientY, r: pos.r, b: pos.b, moved: false }; e.currentTarget.setPointerCapture(e.pointerId) }}
          onPointerMove={(e) => { const d = drag.current; if (!d) return; const dx = e.clientX - d.x, dy = e.clientY - d.y; if (!d.moved && Math.hypot(dx, dy) < 6) return; d.moved = true; setDragging(true); setPos(clamp(d.r - dx, d.b - dy)) }}
          onPointerUp={() => { const d = drag.current; drag.current = null; setDragging(false); if (d?.moved) localStorage.setItem("clinicAssistantFabPos", JSON.stringify(pos)); else setOpen(true) }}
          onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setOpen(true) } }}>
          ✨ Asistente virtual
        </button>
      )}
      {open && (
        <aside aria-label="Asistente virtual" className="fixed inset-y-0 right-0 z-50 flex w-full max-w-[400px] flex-col bg-white shadow-2xl">
          <header className="flex items-center justify-between border-b border-slate-200 bg-teal-600 px-4 py-3 text-white">
            <strong>✨ Asistente virtual</strong>
            <button type="button" aria-label="Cerrar" onClick={() => setOpen(false)} className="rounded px-2 py-1 hover:bg-teal-700">✕</button>
          </header>
          <div className="flex flex-1 flex-col gap-2 overflow-auto p-4">
            {rows.map((r) => (
              <div key={r.id} className={`max-w-[88%] whitespace-pre-wrap break-words rounded-2xl px-3 py-2 text-sm ${
                r.kind === "user" ? "self-end bg-teal-600 text-white" : r.kind === "err" ? "self-start bg-red-50 text-red-800"
                : r.kind === "hint" ? "self-center bg-transparent text-xs text-slate-500" : "self-start bg-slate-100 text-slate-900"}`}>
                {r.text}
                {r.next && !busy && r.id === rows[rows.length - 1].id && (
                  <div className="mt-2"><button type="button" onClick={() => void send("Confirmé. Si de mi pedido anterior quedaba algo por hacer, seguí con lo siguiente; si no queda nada, decímelo en una frase.")} className="rounded-lg border border-teal-600 bg-white px-3 py-1 text-xs font-semibold text-teal-700 hover:bg-teal-50">Seguir con lo que falta de mi pedido</button></div>
                )}
                {r.token && !r.done && (
                  <div className="mt-2 flex gap-2">
                    <button type="button" disabled={busy} onClick={() => void confirm(r, true)} className="rounded-lg bg-teal-600 px-3 py-1 text-xs font-semibold text-white hover:bg-teal-700 disabled:opacity-50">Confirmar</button>
                    <button type="button" disabled={busy} onClick={() => void confirm(r, false)} className="rounded-lg border border-slate-300 bg-white px-3 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50">Cancelar</button>
                  </div>
                )}
              </div>
            ))}
            {busy && <div className="self-center text-xs text-slate-500">Pensando…</div>}
            <div ref={end} />
          </div>
          {draft && (
            <div className="space-y-2 border-t border-slate-200 bg-amber-50 p-3 text-sm">
              <strong className="block text-slate-900">Audio transcripto: revisalo antes de usarlo</strong>
              <p className="text-xs text-slate-600">Corregí el texto si hace falta y tocá <b>Enviar al asistente</b>: igual que si lo escribieras, entiende si es un pedido (agendar un turno, un pago…) o lo que hiciste en una sesión, y te lo muestra para confirmar. Para guardarlo tal cual con el audio, elegí el paciente.</p>
              <audio controls src={draft.audioUrl} className="w-full" />
              <textarea value={draft.text} onChange={(e) => setDraft({ ...draft, text: e.target.value })} rows={6} maxLength={20000} className="w-full resize-y rounded-lg border border-slate-300 bg-white p-2 text-sm text-slate-900 caret-slate-900" />
              <div>
                <input value={draft.query} onChange={(e) => setDraft({ ...draft, query: e.target.value, patientId: "" })} placeholder="Buscar paciente (nombre o cédula)…" className="w-full rounded-lg border border-slate-300 bg-white p-2 text-sm text-slate-900 placeholder:text-slate-400 caret-slate-900" />
                {matches.map((p) => <button key={p.id} type="button" onClick={() => setDraft({ ...draft, patientId: p.id, query: `${p.firstName} ${p.lastName}` })} className="mt-1 block w-full rounded border border-slate-200 bg-white px-2 py-1 text-left text-slate-900 hover:bg-teal-50">{p.firstName} {p.lastName}{p.cedula ? ` · ${p.cedula}` : ""}</button>)}
                {draft.patientId && <p className="mt-1 text-xs text-teal-700">✓ Paciente elegido</p>}
              </div>
              <p className="text-xs text-slate-600">Si algo del texto no te convence, escuchá el audio y corregilo. El audio se conserva 30 días desde que guardás y después se borra; el texto queda en la historia.</p>
              <div className="flex flex-wrap gap-2">
                <button type="button" disabled={busy || !draft.text.trim()} onClick={() => void sendAsOrder()} className="rounded-lg bg-teal-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-700 disabled:opacity-50">Enviar al asistente</button>
                <button type="button" disabled={busy || !draft.patientId || !draft.text.trim()} onClick={() => void saveDraft(true)} title="Guarda el texto tal cual como sesión de hoy del paciente elegido, junto con el audio" className="rounded-lg border border-teal-600 bg-white px-3 py-1.5 text-xs font-semibold text-teal-700 hover:bg-teal-50 disabled:opacity-50">Guardar tal cual como sesión (con audio)</button>
                <button type="button" disabled={busy || !draft.patientId || !draft.text.trim()} onClick={() => void saveDraft(false)} className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50">Solo nota</button>
                <button type="button" disabled={busy} onClick={closeDraft} className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50">Descartar</button>
              </div>
            </div>
          )}
          {voiceOn && rec && (
            <div className="flex items-center gap-2 border-t border-slate-200 bg-red-50 px-3 py-2 text-sm text-red-800">
              <span className="h-2 w-2 animate-pulse rounded-full bg-red-600" /> Grabando {Math.floor(rec.seconds / 60)}:{String(rec.seconds % 60).padStart(2, "0")} (máximo 3:00)
              <button type="button" onClick={() => stopRecording()} className="ml-auto rounded-lg bg-red-600 px-3 py-1 text-xs font-semibold text-white">Terminar</button>
              <button type="button" onClick={() => stopRecording(true)} className="rounded-lg border border-red-300 bg-white px-3 py-1 text-xs font-semibold text-red-700">Cancelar</button>
            </div>
          )}
          <form className="flex gap-2 border-t border-slate-200 p-3" onSubmit={(e) => { e.preventDefault(); void send() }}>
            <textarea value={text} onChange={(e) => setText(e.target.value)} rows={2} maxLength={3000} placeholder="Ej: ¿qué turnos hay mañana?"
              onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void send() } }}
              className="flex-1 resize-none rounded-lg border border-slate-300 bg-white p-2 text-sm text-slate-900 placeholder:text-slate-400 caret-slate-900" />
            {voiceOn && <button type="button" aria-label="Grabar una nota de voz" title="Grabar nota de voz (máx. 3 min). El audio se envía a OpenAI para transcribirlo." disabled={busy || !!rec || !!draft} onClick={() => void startRecording()} className="rounded-lg border border-teal-600 bg-white px-3 text-lg hover:bg-teal-50 disabled:opacity-50">🎙️</button>}
            <button type="submit" disabled={busy} className="rounded-lg bg-teal-600 px-4 text-sm font-semibold text-white hover:bg-teal-700 disabled:opacity-50">Enviar</button>
          </form>
        </aside>
      )}
    </>
  )
}
