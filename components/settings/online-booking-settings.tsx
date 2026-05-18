"use client"

import { Globe, Link2, Lock } from "lucide-react"
import { useEffect, useMemo, useState } from "react"
import { getOnlineBookingSlug, normalizeOnlineBookingSlug } from "@/lib/online-booking-slug"
import { useClinic } from "@/lib/store"
import { canUseOnlineBooking, getSubscriptionPlanLabel } from "@/lib/subscription"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import { Textarea } from "@/components/ui/textarea"

const SLOT_INTERVAL_OPTIONS = [15, 30, 45, 60]
const DEFAULT_TERMS =
  "Comprendo que la reserva requiere una seña previa para confirmar el turno."

type BookingDraft = {
  onlineBookingEnabled: boolean
  onlineBookingDepositAmount: number
  onlineBookingSlotIntervalMinutes: number
  onlineBookingCapacity: number
  onlineBookingTerms: string
  onlineBookingSlug: string
}

export function OnlineBookingSettings() {
  const { clinic, branches, updateBranch } = useClinic()
  const onlineBookingAvailable = canUseOnlineBooking(clinic.subscriptionPlan)
  const activeBranches = useMemo(() => branches.filter((branch) => branch.isActive), [branches])
  const [selectedBranchId, setSelectedBranchId] = useState(activeBranches[0]?.id ?? "")
  const [draft, setDraft] = useState<BookingDraft | null>(null)
  const publicSiteOrigin = typeof window !== "undefined" ? window.location.origin : "https://www.appsistemaspymes.com"

  const selectedBranch = useMemo(
    () => activeBranches.find((branch) => branch.id === selectedBranchId) ?? activeBranches[0] ?? null,
    [activeBranches, selectedBranchId],
  )

  useEffect(() => {
    if (!activeBranches.length) {
      setSelectedBranchId("")
      return
    }

    const stillExists = activeBranches.some((branch) => branch.id === selectedBranchId)
    if (!selectedBranchId || !stillExists) {
      setSelectedBranchId(activeBranches[0].id)
    }
  }, [activeBranches, selectedBranchId])

  useEffect(() => {
    if (!selectedBranch) {
      setDraft(null)
      return
    }

    setDraft({
      onlineBookingEnabled: Boolean(selectedBranch.onlineBookingEnabled),
      onlineBookingDepositAmount: selectedBranch.onlineBookingDepositAmount ?? 500,
      onlineBookingSlotIntervalMinutes: selectedBranch.onlineBookingSlotIntervalMinutes ?? 30,
      onlineBookingCapacity: selectedBranch.onlineBookingCapacity ?? 1,
      onlineBookingTerms: selectedBranch.onlineBookingTerms ?? DEFAULT_TERMS,
      onlineBookingSlug: selectedBranch.onlineBookingSlug ?? "",
    })
  }, [selectedBranch])

  const normalizedDraftSlug = useMemo(
    () => normalizeOnlineBookingSlug(draft?.onlineBookingSlug ?? ""),
    [draft?.onlineBookingSlug],
  )

  const publicBookingSlugPreview = useMemo(() => {
    if (!selectedBranch || !draft) return ""
    return getOnlineBookingSlug({
      ...selectedBranch,
      clinicName: clinic.name,
      onlineBookingSlug: normalizedDraftSlug,
    })
  }, [clinic.name, draft, normalizedDraftSlug, selectedBranch])

  const conflictingBranch = useMemo(() => {
    if (!selectedBranch || !publicBookingSlugPreview) return null
    return branches.find((branch) =>
      branch.id !== selectedBranch.id &&
      getOnlineBookingSlug({ ...branch, clinicName: clinic.name }) === publicBookingSlugPreview,
    ) ?? null
  }, [branches, clinic.name, publicBookingSlugPreview, selectedBranch])

  const hasChanges = useMemo(() => {
    if (!selectedBranch || !draft) return false

    return (
      Boolean(selectedBranch.onlineBookingEnabled) !== draft.onlineBookingEnabled ||
      (selectedBranch.onlineBookingDepositAmount ?? 500) !== draft.onlineBookingDepositAmount ||
      (selectedBranch.onlineBookingSlotIntervalMinutes ?? 30) !== draft.onlineBookingSlotIntervalMinutes ||
      (selectedBranch.onlineBookingCapacity ?? 1) !== draft.onlineBookingCapacity ||
      (selectedBranch.onlineBookingTerms ?? DEFAULT_TERMS) !== draft.onlineBookingTerms ||
      normalizeOnlineBookingSlug(selectedBranch.onlineBookingSlug ?? "") !== normalizedDraftSlug
    )
  }, [draft, normalizedDraftSlug, selectedBranch])

  const handleSave = () => {
    if (!selectedBranch || !draft || !hasChanges || conflictingBranch) return

    updateBranch(selectedBranch.id, {
      onlineBookingEnabled: draft.onlineBookingEnabled,
      onlineBookingDepositAmount: draft.onlineBookingDepositAmount,
      onlineBookingSlotIntervalMinutes: draft.onlineBookingSlotIntervalMinutes,
      onlineBookingCapacity: draft.onlineBookingCapacity,
      onlineBookingTerms: draft.onlineBookingTerms,
      onlineBookingSlug: publicBookingSlugPreview || undefined,
    })
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Reservas online por sucursal</CardTitle>
        <CardDescription>
          {onlineBookingAvailable
            ? "Configura el link publico, la seña y la disponibilidad que verán tus pacientes."
            : `Disponible solo para el plan ${getSubscriptionPlanLabel("premium")}.`}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {!onlineBookingAvailable ? (
          <div className="rounded-lg border border-dashed bg-muted/30 p-4 text-sm text-muted-foreground">
            <div className="mb-2 flex items-center gap-2 font-medium text-foreground">
              <Lock className="h-4 w-4" />
              Funcionalidad Premium
            </div>
            Activa el plan Premium para habilitar links públicos por sucursal, toma automática de solicitudes y cupos online.
          </div>
        ) : null}

        {selectedBranch ? (
          <div className="rounded-xl border p-4">
            <div className="mb-4 grid gap-4 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-end">
              <div className="space-y-1.5">
                <Label>Sucursal</Label>
                <Select value={selectedBranch.id} onValueChange={setSelectedBranchId}>
                  <SelectTrigger className="max-w-sm">
                    <SelectValue placeholder="Seleccionar sucursal" />
                  </SelectTrigger>
                  <SelectContent>
                    {activeBranches.map((branch) => (
                      <SelectItem key={branch.id} value={branch.id}>
                        {branch.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="flex items-center gap-2">
                {selectedBranch.isPrimary ? <Badge variant="secondary">Principal</Badge> : null}
                <Label htmlFor={`online-booking-${selectedBranch.id}`} className="text-sm">
                  Reservas online
                </Label>
                <Switch
                  id={`online-booking-${selectedBranch.id}`}
                  checked={draft?.onlineBookingEnabled ?? false}
                  disabled={!onlineBookingAvailable}
                  onCheckedChange={(checked) =>
                    setDraft((current) => (current ? { ...current, onlineBookingEnabled: checked } : current))
                  }
                />
              </div>
            </div>

            <p className="mb-4 text-sm text-muted-foreground">
              Define cómo se tomarán los turnos online de {selectedBranch.name}.
            </p>

            <div className="grid gap-4 md:grid-cols-3">
              <div className="space-y-1.5">
                <Label>Monto de seña</Label>
                <Input
                  type="number"
                  min={0}
                  step="1"
                  value={draft?.onlineBookingDepositAmount ?? 500}
                  disabled={!onlineBookingAvailable}
                  onChange={(event) =>
                    setDraft((current) =>
                      current
                        ? {
                            ...current,
                            onlineBookingDepositAmount: Math.max(0, Number(event.target.value) || 0),
                          }
                        : current,
                    )
                  }
                />
              </div>

              <div className="space-y-1.5">
                <Label>Intervalo de turnos</Label>
                <select
                  className="flex h-10 w-full rounded-md border bg-background px-3 text-sm"
                  value={String(draft?.onlineBookingSlotIntervalMinutes ?? 30)}
                  disabled={!onlineBookingAvailable}
                  onChange={(event) =>
                    setDraft((current) =>
                      current
                        ? {
                            ...current,
                            onlineBookingSlotIntervalMinutes: Number(event.target.value),
                          }
                        : current,
                    )
                  }
                >
                  {SLOT_INTERVAL_OPTIONS.map((minutes) => (
                    <option key={minutes} value={minutes}>
                      {minutes} minutos
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <Label>Capacidad simultánea</Label>
                <Input
                  type="number"
                  min={1}
                  step="1"
                  value={draft?.onlineBookingCapacity ?? 1}
                  disabled={!onlineBookingAvailable}
                  onChange={(event) =>
                    setDraft((current) =>
                      current
                        ? {
                            ...current,
                            onlineBookingCapacity: Math.max(1, Number(event.target.value) || 1),
                          }
                        : current,
                    )
                  }
                />
              </div>
            </div>

            <div className="mt-4 space-y-1.5">
              <Label>Texto de aceptación</Label>
              <Textarea
                rows={3}
                disabled={!onlineBookingAvailable}
                value={draft?.onlineBookingTerms ?? DEFAULT_TERMS}
                onChange={(event) =>
                  setDraft((current) => (current ? { ...current, onlineBookingTerms: event.target.value } : current))
                }
              />
            </div>

            <div className="mt-4 space-y-1.5">
              <Label>Slug publico</Label>
              <Input
                disabled={!onlineBookingAvailable}
                value={draft?.onlineBookingSlug ?? ""}
                onChange={(event) =>
                  setDraft((current) => (current ? { ...current, onlineBookingSlug: event.target.value } : current))
                }
                placeholder="Se genera automaticamente si lo dejas vacio"
              />
              <p className="text-xs text-muted-foreground">
                Usa letras, numeros y guiones. Si lo dejas vacio, generamos el link con la clinica y la sucursal.
              </p>
              {conflictingBranch ? (
                <p className="text-xs text-destructive">
                  Ese slug ya lo usa la sucursal {conflictingBranch.name}. Elige otro.
                </p>
              ) : null}
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <div className="rounded-lg bg-muted/30 p-3 text-sm">
                <div className="mb-1 flex items-center gap-2 font-medium">
                  <Globe className="h-4 w-4" />
                  Link público de reserva
                </div>
                <div className="flex items-center gap-2 text-muted-foreground">
                  <Link2 className="h-4 w-4" />
                  <span className="break-all">{`${publicSiteOrigin}/turnos/${publicBookingSlugPreview}`}</span>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  disabled={!hasChanges}
                  onClick={() =>
                    setDraft({
                      onlineBookingEnabled: Boolean(selectedBranch.onlineBookingEnabled),
                      onlineBookingDepositAmount: selectedBranch.onlineBookingDepositAmount ?? 500,
                      onlineBookingSlotIntervalMinutes: selectedBranch.onlineBookingSlotIntervalMinutes ?? 30,
                      onlineBookingCapacity: selectedBranch.onlineBookingCapacity ?? 1,
                      onlineBookingTerms: selectedBranch.onlineBookingTerms ?? DEFAULT_TERMS,
                      onlineBookingSlug: selectedBranch.onlineBookingSlug ?? "",
                    })
                  }
                >
                  Descartar
                </Button>
                <Button type="button" disabled={!hasChanges || Boolean(conflictingBranch)} onClick={handleSave}>
                  Guardar cambios
                </Button>
              </div>
            </div>
          </div>
        ) : (
          <div className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">
            No hay sucursales activas para configurar reservas online.
          </div>
        )}
      </CardContent>
    </Card>
  )
}
