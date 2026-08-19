"use client"

import { useMemo, useState } from "react"
import { CheckCircle2, Clock3, ScanLine, Search } from "lucide-react"
import { format } from "date-fns"
import { useClinic } from "@/lib/store"
import { registerPatientCheckInInSupabase } from "@/lib/supabase/patient-check-ins"
import { PageHeader } from "@/components/shared/page-header"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { toast } from "sonner"
import Link from "next/link"

export default function RecepcionPage() {
  const { clinic, patients, appointments, payments } = useClinic()
  const [query, setQuery] = useState("")
  const [patientId, setPatientId] = useState("")
  const [saving, setSaving] = useState(false)
  const [checkedInAt, setCheckedInAt] = useState<string | null>(null)
  const today = format(new Date(), "yyyy-MM-dd")
  const patient = patients.find((item) => item.id === patientId)
  const matches = useMemo(() => {
    const normalized = query.trim().toLocaleLowerCase("es-UY")
    if (normalized.length < 2) return []
    return patients.filter((item) => item.status === "activo" && `${item.firstName} ${item.lastName} ${item.cedula}`.toLocaleLowerCase("es-UY").includes(normalized)).slice(0, 8)
  }, [patients, query])
  const appointment = appointments
    .filter((item) => item.patientId === patientId && item.date === today && !["cancelado", "no_asistio"].includes(item.status))
    .sort((a, b) => a.startTime.localeCompare(b.startTime))[0]
  const pendingPayments = payments.filter((item) => item.patientId === patientId && item.status === "pendiente")

  const selectPatient = (id: string) => {
    setPatientId(id)
    setQuery("")
    setCheckedInAt(null)
  }

  const checkIn = async () => {
    if (!patient) return
    setSaving(true)
    try {
      await registerPatientCheckInInSupabase({ clinicId: clinic.id, patientId: patient.id, appointmentId: appointment?.id })
      setCheckedInAt(new Date().toLocaleTimeString("es-UY", { hour: "2-digit", minute: "2-digit" }))
      toast.success("Llegada registrada correctamente.")
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo registrar la llegada.")
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Recepción" description="Registro interno de llegadas. No muestra diagnósticos ni información clínica sensible.">
        <Button variant="outline" asChild><Link href={`/kiosco/${clinic.id}`} target="_blank">Abrir kiosco</Link></Button>
      </PageHeader>
      <div className="mx-auto grid w-full max-w-5xl gap-6 lg:grid-cols-[1fr_1.15fr]">
        <Card>
          <CardHeader><CardTitle className="flex items-center gap-2"><Search className="h-5 w-5" />Identificar paciente</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <Input autoFocus value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Nombre o cédula" />
            {matches.length > 0 && <div className="overflow-hidden rounded-md border">{matches.map((item) => <button key={item.id} type="button" onClick={() => selectPatient(item.id)} className="block w-full border-b px-3 py-3 text-left text-sm last:border-0 hover:bg-muted"><span className="block font-medium">{item.firstName} {item.lastName}</span><span className="text-muted-foreground">CI: {item.cedula}</span></button>)}</div>}
            {!patient && <p className="text-sm text-muted-foreground">Ingresá al menos dos caracteres para buscar.</p>}
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle className="flex items-center gap-2"><ScanLine className="h-5 w-5" />Confirmación de llegada</CardTitle></CardHeader>
          <CardContent className="space-y-5">
            {!patient ? <p className="text-sm text-muted-foreground">Seleccioná un paciente para registrar su llegada.</p> : <>
              <div><p className="text-xl font-semibold">{patient.firstName} {patient.lastName}</p><p className="text-sm text-muted-foreground">CI: {patient.cedula}</p></div>
              {appointment ? <div className="rounded-lg border border-primary/20 bg-primary/5 p-4"><div className="flex items-center gap-2 font-medium"><Clock3 className="h-4 w-4" />Turno de hoy</div><p className="mt-1 text-sm">{appointment.startTime} – {appointment.endTime} · {appointment.type}</p><Badge className="mt-2" variant="secondary">{appointment.status.replaceAll("_", " ")}</Badge></div> : <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">No tiene un turno activo registrado para hoy.</div>}
              {pendingPayments.length > 0 && <p className="text-sm text-muted-foreground">Hay {pendingPayments.length} pago{pendingPayments.length === 1 ? "" : "s"} pendiente{pendingPayments.length === 1 ? "" : "s"}. Revisalo desde Pagos si corresponde.</p>}
              {checkedInAt ? <div className="flex items-center gap-2 rounded-lg bg-emerald-50 p-4 text-emerald-900"><CheckCircle2 className="h-5 w-5" />Llegada registrada a las {checkedInAt}.</div> : <Button className="w-full" size="lg" disabled={saving} onClick={checkIn}>{saving ? "Registrando..." : "Registrar llegada"}</Button>}
            </>}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
