"use client"

import { useEffect, useMemo, useState } from "react"
import { Loader2, Upload, CheckCircle2 } from "lucide-react"
import { format } from "date-fns"
import { es } from "date-fns/locale"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"

type Slot = {
  startTime: string
  endTime: string
  availableCapacity: number
  totalCapacity: number
}

type BranchBookingFormProps = {
  branchId: string
  branchName: string
  clinicName: string
  publicPath?: string
  depositAmount: number
  terms: string
}

export function BranchBookingForm({
  branchId,
  branchName,
  clinicName,
  publicPath,
  depositAmount,
  terms,
}: BranchBookingFormProps) {
  const today = useMemo(() => format(new Date(), "yyyy-MM-dd"), [])
  const [selectedDate, setSelectedDate] = useState(today)
  const [slots, setSlots] = useState<Slot[]>([])
  const [selectedSlot, setSelectedSlot] = useState<Slot | null>(null)
  const [loadingSlots, setLoadingSlots] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [firstName, setFirstName] = useState("")
  const [lastName, setLastName] = useState("")
  const [phone, setPhone] = useState("")
  const [notes, setNotes] = useState("")
  const [acceptedTerms, setAcceptedTerms] = useState(false)
  const [receipt, setReceipt] = useState<File | null>(null)
  const [error, setError] = useState("")
  const [success, setSuccess] = useState("")

  const loadAvailability = async (date: string) => {
    setLoadingSlots(true)
    setError("")
    setSelectedSlot(null)

    try {
      const response = await fetch(`/api/public-booking/branches/${branchId}/availability?date=${encodeURIComponent(date)}`)
      const payload = await response.json().catch(() => ({}))
      if (!response.ok) {
        throw new Error(payload.error || "No se pudo cargar la disponibilidad")
      }
      setSlots(payload.slots ?? [])
    } catch (fetchError) {
      setSlots([])
      setError(fetchError instanceof Error ? fetchError.message : "No se pudo cargar la disponibilidad")
    } finally {
      setLoadingSlots(false)
    }
  }

  useEffect(() => {
    let cancelled = false

    void (async () => {
      setLoadingSlots(true)
      setError("")
      setSelectedSlot(null)

      try {
        const response = await fetch(`/api/public-booking/branches/${branchId}/availability?date=${encodeURIComponent(selectedDate)}`)
        const payload = await response.json().catch(() => ({}))
        if (!response.ok) {
          throw new Error(payload.error || "No se pudo cargar la disponibilidad")
        }
        if (!cancelled) {
          setSlots(payload.slots ?? [])
        }
      } catch (fetchError) {
        if (!cancelled) {
          setSlots([])
          setError(fetchError instanceof Error ? fetchError.message : "No se pudo cargar la disponibilidad")
        }
      } finally {
        if (!cancelled) {
          setLoadingSlots(false)
        }
      }
    })()

    return () => {
      cancelled = true
    }
  }, [branchId, selectedDate])

  const availableSlots = slots.filter((slot) => slot.availableCapacity > 0)

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!selectedSlot) {
      setError("Selecciona un horario disponible")
      return
    }
    if (!receipt) {
      setError("Adjunta el comprobante de reserva")
      return
    }

    setSubmitting(true)
    setError("")
    setSuccess("")

    try {
      const formData = new FormData()
      formData.set("date", selectedDate)
      formData.set("startTime", selectedSlot.startTime)
      formData.set("endTime", selectedSlot.endTime)
      formData.set("firstName", firstName.trim())
      formData.set("lastName", lastName.trim())
      formData.set("phone", phone.trim())
      formData.set("notes", notes.trim())
      formData.set("acceptedTerms", String(acceptedTerms))
      formData.set("receipt", receipt)

      const response = await fetch(`/api/public-booking/branches/${branchId}/requests`, {
        method: "POST",
        body: formData,
      })

      const payload = await response.json().catch(() => ({}))
      if (!response.ok) {
        throw new Error(payload.error || "No se pudo enviar la solicitud")
      }

      setSuccess(payload.message || "Solicitud enviada correctamente")
      setFirstName("")
      setLastName("")
      setPhone("")
      setNotes("")
      setAcceptedTerms(false)
      setReceipt(null)
      setSelectedSlot(null)
      await loadAvailability(selectedDate)
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "No se pudo enviar la solicitud")
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-4 py-10">
      <div className="space-y-2">
        <p className="text-sm font-medium uppercase tracking-wide text-primary">Reserva online</p>
        <h1 className="text-3xl font-bold tracking-tight">{clinicName}</h1>
        <p className="text-base text-muted-foreground">
          Sucursal {branchName}. Completa tu solicitud y adjunta el comprobante para reservar tu horario.
        </p>
        {publicPath ? <p className="text-sm text-muted-foreground">{publicPath}</p> : null}
      </div>

      <div className="grid gap-6 lg:grid-cols-[0.95fr_1.05fr]">
        <Card>
          <CardHeader>
            <CardTitle>Disponibilidad</CardTitle>
            <CardDescription>Los horarios se actualizan en cuanto la reserva queda registrada.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-1.5">
              <Label>Fecha</Label>
              <Input type="date" min={today} value={selectedDate} onChange={(event) => setSelectedDate(event.target.value)} />
            </div>

            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <p className="text-sm font-medium">
                  {format(new Date(`${selectedDate}T00:00:00`), "EEEE d 'de' MMMM", { locale: es })}
                </p>
                {loadingSlots ? <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" /> : null}
              </div>

              <div className="space-y-1.5">
                <Label>Horario disponible</Label>
                <Select
                  value={selectedSlot?.startTime ?? ""}
                  onValueChange={(value) => {
                    const slot = availableSlots.find((item) => item.startTime === value) ?? null
                    setSelectedSlot(slot)
                  }}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Selecciona un horario" />
                  </SelectTrigger>
                  <SelectContent>
                    {availableSlots.map((slot) => (
                      <SelectItem key={`${slot.startTime}-${slot.endTime}`} value={slot.startTime}>
                        {slot.startTime} · {slot.availableCapacity} de {slot.totalCapacity} disponibles
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {!loadingSlots && availableSlots.length === 0 ? (
                <div className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">
                  No hay horarios disponibles para esta fecha.
                </div>
              ) : null}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Enviar solicitud</CardTitle>
            <CardDescription>
              Seña requerida: ${depositAmount}. Al enviar la solicitud, el horario quedará reservado en el sistema.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label>Nombre</Label>
                  <Input value={firstName} onChange={(event) => setFirstName(event.target.value)} required />
                </div>
                <div className="space-y-1.5">
                  <Label>Apellido</Label>
                  <Input value={lastName} onChange={(event) => setLastName(event.target.value)} required />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label>Celular de contacto</Label>
                <Input value={phone} onChange={(event) => setPhone(event.target.value)} required />
              </div>

              <div className="space-y-1.5">
                <Label>Comprobante de pago</Label>
                <div className="rounded-lg border border-dashed p-3">
                  <div className="mb-2 flex items-center gap-2 text-sm font-medium">
                    <Upload className="h-4 w-4" />
                    Adjunta imagen o PDF
                  </div>
                  <Input
                    type="file"
                    accept="image/*,application/pdf"
                    onChange={(event) => setReceipt(event.target.files?.[0] ?? null)}
                    required
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label>Comentario opcional / Motivo de la consulta</Label>
                <Textarea rows={3} value={notes} onChange={(event) => setNotes(event.target.value)} />
              </div>

              <label className="flex items-start gap-3 rounded-lg border p-3">
                <Checkbox checked={acceptedTerms} onCheckedChange={(checked) => setAcceptedTerms(Boolean(checked))} />
                <span className="text-sm text-muted-foreground">{terms}</span>
              </label>

              {error ? <p className="text-sm text-destructive">{error}</p> : null}
              {success ? (
                <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-700">
                  <div className="flex items-center gap-2 font-medium">
                    <CheckCircle2 className="h-4 w-4" />
                    Solicitud enviada
                  </div>
                  <p className="mt-1">{success}</p>
                </div>
              ) : null}

              <Button type="submit" className="w-full" disabled={submitting || !acceptedTerms || !selectedSlot}>
                {submitting ? "Enviando solicitud..." : "Solicitar turno"}
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
