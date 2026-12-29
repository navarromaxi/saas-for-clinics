"use client"

import { useEffect, useRef, useState } from "react"
import { getSupabaseClient } from "@/lib/supabase/client"
import { useClinic } from "@/lib/store"

type Turn = { role: "user" | "assistant"; text: string }
type Row = { id: number; kind: "user" | "assistant" | "err" | "hint"; text: string; token?: string; done?: boolean }
const INTRO = "Preguntame lo que necesites del sistema. Por ejemplo: «¿qué turnos hay mañana?», «¿quién debe plata?», «¿cuánto cobramos este mes?» o «resumen de Ana Pérez». También puedo cargar: crear y editar pacientes, agendar y mover turnos, registrar pagos, sesiones y gastos, y manejar reservas online y lista de espera (siempre te muestro un resumen y guardo solo si apretás Confirmar). No veo datos clínicos."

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
  const { clinic, refreshClinicData } = useClinic()
  const clinicId = clinic.id
  // Se guarda para qué clínica está activado: al cambiar de clínica queda oculto hasta consultar de nuevo.
  const [enabledFor, setEnabledFor] = useState<string | null>(null)
  const enabled = enabledFor === clinicId
  const [open, setOpen] = useState(false)
  const [pos, setPos] = useState<{ r: number; b: number }>(() => {
    try { const saved = JSON.parse(localStorage.getItem("clinicAssistantFabPos") || "null"); if (saved) return saved } catch { /* posición por defecto */ }
    return { r: 20, b: 20 }
  })
  const [dragging, setDragging] = useState(false)
  const [rows, setRows] = useState<Row[]>([{ id: 0, kind: "hint", text: INTRO }])
  const [turns, setTurns] = useState<Turn[]>([])
  const [text, setText] = useState("")
  const [busy, setBusy] = useState(false)
  const drag = useRef<{ x: number; y: number; r: number; b: number; moved: boolean } | null>(null)
  const end = useRef<HTMLDivElement>(null)
  const seq = useRef(1)

  useEffect(() => {
    let live = true
    call(clinicId).then((d) => { if (live) setEnabledFor(d.enabled === true ? clinicId : null) }).catch(() => { /* sin sesión o apagado: queda oculto */ })
    return () => { live = false }
  }, [clinicId])
  useEffect(() => { end.current?.scrollIntoView({ block: "end" }) }, [rows, open])

  if (!enabled) return null
  const add = (kind: Row["kind"], t: string, token?: string) => setRows((prev) => [...prev, { id: seq.current++, kind, text: t, token }])
  const settle = (id: number) => setRows((prev) => prev.map((r) => (r.id === id ? { ...r, done: true } : r)))
  const clamp = (r: number, b: number) => ({ r: Math.max(4, Math.min(window.innerWidth - 190, r)), b: Math.max(4, Math.min(window.innerHeight - 56, b)) })

  const send = async () => {
    const t = text.trim()
    if (!t || busy) return
    setText(""); setBusy(true)
    const next = [...turns, { role: "user" as const, text: t }]
    setTurns(next); add("user", t)
    try {
      const r = await call(clinicId, { messages: next.slice(-20) })
      setTurns([...next, { role: "assistant", text: r.message }]); add("assistant", r.message, r.pending?.token)
    } catch (e: any) { add("err", e.message) }
    setBusy(false)
  }

  const confirm = async (row: Row, yes: boolean) => {
    if (!row.token || row.done || busy) return
    settle(row.id)
    if (!yes) { add("hint", "Cancelado: no guardé nada."); setTurns((p) => [...p, { role: "user", text: "Cancelá esa propuesta." }, { role: "assistant", text: "Listo, no guardé nada." }]); return }
    setBusy(true)
    try {
      const r = await call(clinicId, { confirm: row.token })
      add(r.ok ? "assistant" : "err", r.message)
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
          <form className="flex gap-2 border-t border-slate-200 p-3" onSubmit={(e) => { e.preventDefault(); void send() }}>
            <textarea value={text} onChange={(e) => setText(e.target.value)} rows={2} maxLength={3000} placeholder="Ej: ¿qué turnos hay mañana?"
              onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void send() } }}
              className="flex-1 resize-none rounded-lg border border-slate-300 bg-white p-2 text-sm text-slate-900 placeholder:text-slate-400 caret-slate-900" />
            <button type="submit" disabled={busy} className="rounded-lg bg-teal-600 px-4 text-sm font-semibold text-white hover:bg-teal-700 disabled:opacity-50">Enviar</button>
          </form>
        </aside>
      )}
    </>
  )
}
