"use client"

import { useEffect, useState } from "react"
import { Card, CardContent } from "@/components/ui/card"
import { getSupabaseClient } from "@/lib/supabase/client"
import { useClinic } from "@/lib/store"

type Note = { id: string; text: string; savedAt: string; seconds: number | null; audioUrl: string | null; audioExpiresAt: string | null }

/** Notas de voz transcriptas del paciente (dictadas con el asistente virtual). Si la clínica no tiene la función, no muestra nada. */
export function VoiceNotes({ patientId }: { patientId: string }) {
  const { clinic } = useClinic()
  const [notes, setNotes] = useState<Note[]>([])
  useEffect(() => {
    let live = true
    void (async () => {
      try {
        const { data } = await getSupabaseClient().auth.getSession()
        if (!data.session) return
        const r = await fetch(`/api/clinic-assistant/${clinic.id}/voice?patientId=${patientId}`, { headers: { Authorization: `Bearer ${data.session.access_token}` } })
        if (!r.ok) return
        const body = await r.json()
        if (live) setNotes(body.notes ?? [])
      } catch { /* sin acceso: no se muestra */ }
    })()
    return () => { live = false }
  }, [clinic.id, patientId])
  if (!notes.length) return null
  return (
    <Card className="mt-4"><CardContent className="space-y-3 p-4">
      <h3 className="font-semibold">🎙️ Notas de voz</h3>
      {notes.map((n) => (
        <div key={n.id} className="rounded-lg border p-3 text-sm">
          <p className="mb-1 text-xs text-muted-foreground">{new Date(n.savedAt).toLocaleString("es-UY", { timeZone: "America/Montevideo", dateStyle: "long", timeStyle: "short" })}</p>
          <p className="whitespace-pre-wrap">{n.text}</p>
          {n.audioUrl ? <div className="mt-2"><audio controls src={n.audioUrl} className="w-full" /><p className="mt-1 text-xs text-muted-foreground">El audio se borra el {new Date(n.audioExpiresAt!).toLocaleDateString("es-UY")}; el texto queda.</p></div>
            : <p className="mt-2 text-xs text-muted-foreground">Audio ya borrado (se conserva 30 días). El texto queda.</p>}
        </div>
      ))}
    </CardContent></Card>
  )
}
