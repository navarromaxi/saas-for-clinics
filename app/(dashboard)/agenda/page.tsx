"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import { CalendarSync, CheckCircle2, Clock3, Link2Off, MapPin, Plus, RefreshCw, Sparkles } from "lucide-react"
import { Button } from "@/components/shared/async-button"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { PageHeader } from "@/components/shared/page-header"
import { CalendarView } from "@/components/appointments/calendar-view"
import { AppointmentForm } from "@/components/appointments/appointment-form"
import { PendingRequestsDialog } from "@/components/appointments/pending-requests-dialog"
import { useAppointmentsQuery } from "@/hooks/use-appointments-query"
import { fetchAppointmentsFromSupabase } from "@/lib/supabase/appointments"
import { DataLoadState } from "@/components/shared/data-load-state"
import { useClinic } from "@/lib/store"
import { canUseOnlineBooking } from "@/lib/subscription"
import { toast } from "sonner"
import type { Appointment } from "@/lib/types"
import { getClinicSpecialtyConfig } from "@/lib/clinic-specialties"
import {
  isGoogleCalendarConfigured,
  requestGoogleCalendarAuthorizationCode,
  type GoogleCalendarListEntry,
} from "@/lib/google-calendar"
import { getSupabaseClient } from "@/lib/supabase/client"

type AppointmentFormInput = {
  branchId: string
  patientId: string
  bookingSource: "manual" | "online"
  requesterFirstName: string
  requesterLastName: string
  requesterPhone: string
  professionalName: string
  date: string
  startTime: string
  endTime: string
  type: string
  status: "programado" | "pendiente_confirmacion" | "realizado" | "cancelado" | "no_asistio"
  notes: string
}

type SyncResponse = {
  synced: boolean
  reason?: "branch_not_connected" | "calendar_not_selected" | "google_event_missing"
  googleCalendarId: string | null
  googleEventId: string | null
}

type BackfillResponse = {
  syncedCount: number
  updatedAppointments: Array<{
    appointmentId: string
    googleCalendarId: string | null
    googleEventId: string | null
  }>
}

function getGoogleCalendarUserErrorMessage(error: unknown, fallback: string) {
  const message = error instanceof Error ? error.message : String(error ?? "")
  const normalized = message.toLowerCase()

  if (normalized.includes("token has been expired or revoked")) {
    if (fallback === "No se pudo crear el turno") {
      return "Agenda creada pero no sincronizada con tu cuenta de Google. Reconecta la cuenta de Gmail, por favor."
    }

    return `${fallback}. Reconecta la cuenta de Gmail, por favor.`
  }

  return error instanceof Error ? error.message : fallback
}

function buildLocalDateTime(date: string, time: string) {
  const safeDate = date.trim()
  const safeTime = time.trim()

  if (/^\d{4}-\d{2}-\d{2}$/.test(safeDate) && /^\d{2}:\d{2}$/.test(safeTime)) {
    return `${safeDate}T${safeTime}:00`
  }

  if (/^\d{4}-\d{2}-\d{2}$/.test(safeDate) && /^\d{2}:\d{2}:\d{2}$/.test(safeTime)) {
    return `${safeDate}T${safeTime}`
  }

  return `${safeDate}T${safeTime}`
}

export default function AgendaPage() {
  const { clinic, addAppointment, updateAppointment, deleteAppointment, branches, patients, updateBranch } = useClinic()
  const specialty = getClinicSpecialtyConfig(clinic.clinicType)
  const activeBranches = useMemo(() => branches.filter((branch) => branch.isActive), [branches])
  const [formOpen, setFormOpen] = useState(false)
  const [editingAppointment, setEditingAppointment] = useState<Appointment | undefined>()
  const [defaultDate, setDefaultDate] = useState<string>()
  const [defaultTime, setDefaultTime] = useState<string>()
  const [selectedBranchId, setSelectedBranchId] = useState("")
  const [pendingDialogOpen, setPendingDialogOpen] = useState(false)
  const [googleCalendars, setGoogleCalendars] = useState<GoogleCalendarListEntry[]>([])
  const [googleLoading, setGoogleLoading] = useState(false)
  const googleConfigured = isGoogleCalendarConfigured()
  const selectedBranch = useMemo(
    () => activeBranches.find((branch) => branch.id === selectedBranchId) ?? null,
    [activeBranches, selectedBranchId],
  )
  const { appointments: pendingAppointments, loading: pendingLoading, error: pendingError, retry: retryPending } = useAppointmentsQuery({ status: "pendiente_confirmacion" })
  const pendingCount = pendingAppointments.length
  const canManageOnlineRequests = canUseOnlineBooking(clinic.subscriptionPlan)

  useEffect(() => {
    const defaultBranchId = activeBranches[0]?.id
    if (!defaultBranchId) return

    const selectedBranchStillExists = activeBranches.some((branch) => branch.id === selectedBranchId)
    if (!selectedBranchId || !selectedBranchStillExists) {
      setSelectedBranchId(defaultBranchId)
    }
  }, [activeBranches, selectedBranchId])

  const getSupabaseAccessToken = async () => {
    const supabase = getSupabaseClient()
    const { data, error } = await supabase.auth.getSession()
    if (error || !data.session?.access_token) {
      throw new Error("No hay una sesion valida para operar Google Calendar")
    }
    return data.session.access_token
  }

  const authorizedJsonFetch = useCallback(async <T,>(input: string, init?: RequestInit): Promise<T> => {
    const accessToken = await getSupabaseAccessToken()
    const response = await fetch(input, {
      ...init,
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${accessToken}`,
        ...(init?.headers ?? {}),
      },
    })

    const payload = await response.json().catch(() => ({})) as { error?: string }
    if (!response.ok) {
      throw new Error(payload.error || "La operacion con Google Calendar fallo")
    }

    return payload as T
  }, [])

  const loadBranchCalendars = useCallback(async (branchId: string) => {
    const result = await authorizedJsonFetch<{ calendars: GoogleCalendarListEntry[] }>(
      `/api/google-calendar/branches/${branchId}/calendars`,
      { method: "GET" },
    )
    setGoogleCalendars(result.calendars)
    return result.calendars
  }, [authorizedJsonFetch])

  useEffect(() => {
    if (!googleConfigured || !selectedBranch?.id) {
      setGoogleCalendars([])
      return
    }

    if (!selectedBranch.googleCalendarConnected) {
      setGoogleCalendars([])
      return
    }

    let cancelled = false

    void loadBranchCalendars(selectedBranch.id)
      .catch((error) => {
        if (!cancelled) {
          setGoogleCalendars([])
          console.error("No se pudieron cargar calendarios de la sucursal", error)
          toast.error(getGoogleCalendarUserErrorMessage(error, "No se pudieron cargar los calendarios de Google"))
        }
      })

    return () => {
      cancelled = true
    }
  }, [googleConfigured, loadBranchCalendars, selectedBranch])

  const handleConnectGoogle = async () => {
    if (!googleConfigured) {
      toast.error("Falta configurar NEXT_PUBLIC_GOOGLE_CLIENT_ID para usar Google Calendar")
      return
    }

    if (!selectedBranch) {
      toast.error("Selecciona una sucursal antes de conectar Google")
      return
    }

    setGoogleLoading(true)
    try {
      const authCode = await requestGoogleCalendarAuthorizationCode(selectedBranch.id)
      const result = await authorizedJsonFetch<{
        connected: boolean
        selectedCalendarId: string | null
        selectedCalendarSummary: string | null
        calendars: GoogleCalendarListEntry[]
      }>(`/api/google-calendar/branches/${selectedBranch.id}/connection`, {
        method: "POST",
        body: JSON.stringify(authCode),
      })

      setGoogleCalendars(result.calendars)
      await updateBranch(selectedBranch.id, {
        googleCalendarConnected: true,
        googleCalendarId: result.selectedCalendarId ?? undefined,
        googleCalendarSummary: result.selectedCalendarSummary ?? undefined,
      })
      toast.success(`Google Calendar conectado para ${selectedBranch.name}`)
    } catch (error) {
      toast.error(getGoogleCalendarUserErrorMessage(error, "No se pudo conectar Google Calendar"))
    } finally {
      setGoogleLoading(false)
    }
  }

  const handleDisconnectGoogle = async () => {
    if (!selectedBranch) return

    setGoogleLoading(true)
    try {
      await authorizedJsonFetch(`/api/google-calendar/branches/${selectedBranch.id}/connection`, {
        method: "DELETE",
      })
      setGoogleCalendars([])
      await updateBranch(selectedBranch.id, {
        googleCalendarConnected: false,
        googleCalendarId: undefined,
        googleCalendarSummary: undefined,
      })
      toast.success(`Google Calendar desconectado para ${selectedBranch.name}`)
    } catch (error) {
      toast.error(getGoogleCalendarUserErrorMessage(error, "No se pudo desconectar Google Calendar"))
    } finally {
      setGoogleLoading(false)
    }
  }

  const handleGoogleCalendarChange = async (calendarId: string) => {
    if (!selectedBranch) return

    try {
      const result = await authorizedJsonFetch<{ calendarId: string; calendarSummary: string }>(
        `/api/google-calendar/branches/${selectedBranch.id}/calendar`,
        {
          method: "PUT",
          body: JSON.stringify({ calendarId }),
        },
      )

      await updateBranch(selectedBranch.id, {
        googleCalendarConnected: true,
        googleCalendarId: result.calendarId,
        googleCalendarSummary: result.calendarSummary,
      })
      toast.success(`Calendario actualizado para ${selectedBranch.name}`)
    } catch (error) {
      toast.error(getGoogleCalendarUserErrorMessage(error, "No se pudo cambiar el calendario"))
    }
  }

  const handleBackfillBranchAppointments = async () => {
    if (!selectedBranch?.id) {
      toast.error("Selecciona una sucursal para sincronizar sus turnos")
      return
    }

    if (!selectedBranch.googleCalendarConnected || !selectedBranch.googleCalendarId) {
      toast.error("Conecta Google y elige un calendario antes de sincronizar turnos previos")
      return
    }

    setGoogleLoading(true)
    try {
      const branchAppointments = await fetchAppointmentsFromSupabase(clinic.id, { branchId: selectedBranch.id })
      if (branchAppointments.length === 0) {
        toast.error("No hay turnos en esta sucursal para sincronizar")
        return
      }
      const result = await authorizedJsonFetch<BackfillResponse>(
        `/api/google-calendar/branches/${selectedBranch.id}/backfill`,
        {
          method: "POST",
          body: JSON.stringify({
            appointments: branchAppointments.map((appointment) => ({
              appointmentId: appointment.id,
              status: appointment.status,
              googleCalendarId: appointment.googleCalendarId,
              googleEventId: appointment.googleEventId,
              event: appointment.status === "cancelado" ? undefined : buildGoogleEventInput(appointment),
            })),
          }),
        },
      )

      await Promise.all(result.updatedAppointments.map(async (appointment) => {
        await updateAppointment(appointment.appointmentId, {
          googleCalendarId: appointment.googleCalendarId ?? undefined,
          googleEventId: appointment.googleEventId ?? undefined,
        })
      }))

      toast.success(
        result.syncedCount > 0
          ? `Se sincronizaron ${result.syncedCount} turnos de ${selectedBranch.name}`
          : `No habia cambios pendientes para ${selectedBranch.name}`,
      )
    } catch (error) {
      toast.error(getGoogleCalendarUserErrorMessage(error, "No se pudieron sincronizar los turnos previos"))
    } finally {
      setGoogleLoading(false)
    }
  }

  const buildGoogleEventInput = (appointment: Appointment) => {
    const patient = patients.find((item) => item.id === appointment.patientId)
    const branch = branches.find((item) => item.id === appointment.branchId)
    const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || "America/Montevideo"
    const guestName = [appointment.requesterFirstName, appointment.requesterLastName].filter(Boolean).join(" ").trim()
    const summaryName = patient ? `${patient.firstName} ${patient.lastName}` : guestName
    const summary = summaryName ? `${summaryName} - ${appointment.type}` : appointment.type
    const details = [
      appointment.professionalName ? `Profesional: ${appointment.professionalName}` : "",
        branch?.name ? `Sucursal: ${branch.name}` : "",
        appointment.status !== "programado" ? `Estado: ${appointment.status}` : "",
        appointment.requesterPhone ? `Contacto: ${appointment.requesterPhone}` : "",
        appointment.notes ? `Notas: ${appointment.notes}` : "",
      ].filter(Boolean)

    return {
      summary,
      description: details.join("\n"),
      start: {
        dateTime: buildLocalDateTime(appointment.date, appointment.startTime),
        timeZone,
      },
      end: {
        dateTime: buildLocalDateTime(appointment.date, appointment.endTime),
        timeZone,
      },
    }
  }

  const syncAppointmentToGoogle = async (
    appointment: Appointment,
    action: "upsert" | "delete",
    clearStoredEvent = false,
  ) => {
    const result = await authorizedJsonFetch<SyncResponse>("/api/google-calendar/appointments/sync", {
      method: "POST",
      body: JSON.stringify({
        appointmentId: appointment.id,
        branchId: appointment.branchId,
        action,
        googleCalendarId: appointment.googleCalendarId,
        googleEventId: appointment.googleEventId,
        clearStoredEvent,
        event: action === "upsert" ? buildGoogleEventInput(appointment) : undefined,
      }),
    })

    if (result.synced) {
      await updateAppointment(appointment.id, {
        googleCalendarId: result.googleCalendarId ?? undefined,
        googleEventId: result.googleEventId ?? undefined,
      })
      return result.reason ?? "synced"
    }

    return result.reason ?? "not_synced"
  }

  const handleSelectSlot = (date: string, time: string) => {
    setEditingAppointment(undefined)
    setDefaultDate(date)
    setDefaultTime(time)
    setFormOpen(true)
  }

  const handleSelectAppointment = (appointment: Appointment) => {
    setEditingAppointment(appointment)
    setDefaultDate(undefined)
    setDefaultTime(undefined)
    setFormOpen(true)
  }

  const handleSubmit = async (data: AppointmentFormInput) => {
    if (editingAppointment) {
      await updateAppointment(editingAppointment.id, data)
      const nextAppointment: Appointment = { ...editingAppointment, ...data }
      const branchChanged = editingAppointment.branchId !== nextAppointment.branchId

      try {
        if (nextAppointment.status === "cancelado") {
          const result = await syncAppointmentToGoogle(nextAppointment, "delete", true)
          toast.success(result === "synced" ? "Turno cancelado y quitado de Google" : "Turno cancelado")
        } else if (nextAppointment.status === "pendiente_confirmacion") {
          if (editingAppointment.googleCalendarId && editingAppointment.googleEventId) {
            await syncAppointmentToGoogle(editingAppointment, "delete", true)
            await updateAppointment(editingAppointment.id, {
              googleCalendarId: undefined,
              googleEventId: undefined,
            })
          }
          toast.success("Solicitud pendiente actualizada")
        } else {
          if (branchChanged && editingAppointment.googleCalendarId && editingAppointment.googleEventId) {
            await syncAppointmentToGoogle(editingAppointment, "delete", true)
            await updateAppointment(editingAppointment.id, {
              googleCalendarId: undefined,
              googleEventId: undefined,
            })
            nextAppointment.googleCalendarId = undefined
            nextAppointment.googleEventId = undefined
          }

          const result = await syncAppointmentToGoogle(nextAppointment, "upsert")
          toast.success(result === "synced" ? "Turno actualizado y sincronizado con Google" : "Turno actualizado")
        }
      } catch (error) {
        toast.error(
          getGoogleCalendarUserErrorMessage(
            error,
            "Turno actualizado, pero no se pudo sincronizar con Google",
          ),
        )
      }
      return
    }

    const appointment = await addAppointment(data)
    try {
      if (appointment.status === "pendiente_confirmacion") {
        toast.success("Solicitud pendiente creada")
        return
      }

      const result = await syncAppointmentToGoogle(appointment, "upsert")
      toast.success(result === "synced" ? "Turno creado y sincronizado con Google" : "Turno creado")
    } catch (error) {
      toast.error(getGoogleCalendarUserErrorMessage(error, "Turno creado, pero no se pudo sincronizar con Google"))
    }
  }

  const handleDeleteAppointment = async () => {
    if (!editingAppointment) return

    const appointment = editingAppointment

    try {
      const result = await syncAppointmentToGoogle(appointment, "delete")
      await deleteAppointment(appointment.id)
      setFormOpen(false)
      setEditingAppointment(undefined)
      toast.success(
        result === "google_event_missing"
          ? "Turno eliminado en ForClinics. Ya no existia en Google Calendar."
          : "Turno eliminado",
      )
    } catch (error) {
      toast.error(getGoogleCalendarUserErrorMessage(error, "No se pudo eliminar el turno en Google"))
    }
  }

  const handleOpenPendingAppointment = (appointment: Appointment) => {
    setPendingDialogOpen(false)
    setEditingAppointment(appointment)
    setDefaultDate(undefined)
    setDefaultTime(undefined)
    setFormOpen(true)
  }

  const handleApprovePendingAppointment = async (appointment: Appointment) => {
    await updateAppointment(appointment.id, {
      status: "programado",
      approvedAt: new Date().toISOString(),
    })

    try {
      const result = await syncAppointmentToGoogle(
        { ...appointment, status: "programado", approvedAt: new Date().toISOString() },
        "upsert",
      )
      toast.success(result === "synced" ? "Solicitud aprobada y sincronizada con Google" : "Solicitud aprobada")
    } catch (error) {
      toast.error(
        getGoogleCalendarUserErrorMessage(
          error,
          "Solicitud aprobada, pero no se pudo sincronizar con Google",
        ),
      )
    }
  }

  const handleRejectPendingAppointment = async (appointment: Appointment) => {
    await deleteAppointment(appointment.id)
    toast.success("Solicitud rechazada y cupo liberado")
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Agenda"
        description={
          clinic.clinicType === "dental"
            ? `Calendario de turnos y citas de la clínica ${specialty.label.toLowerCase()}.`
            : "Calendario de turnos y citas"
        }
      >
        {canManageOnlineRequests ? (
          <Button variant="outline" onClick={() => setPendingDialogOpen(true)} className="relative">
            <Clock3 className="mr-2 h-4 w-4" />
            Solicitudes pendientes
            {pendingLoading ? <span className="text-xs">Cargando...</span> : pendingCount > 0 ? (
              <span className="ml-2 rounded-full bg-primary px-2 py-0.5 text-xs font-medium text-primary-foreground">
                {pendingCount}
              </span>
            ) : null}
          </Button>
        ) : null}
        <Button onClick={() => {
          setEditingAppointment(undefined)
          setDefaultDate(undefined)
          setDefaultTime(undefined)
          setFormOpen(true)
        }}>
          <Plus className="mr-2 h-4 w-4" />
          Nuevo turno
        </Button>
      </PageHeader>

      <div className="grid gap-3 xl:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
        <Card className="gap-3 overflow-hidden border-primary/10 bg-gradient-to-br from-background via-background to-primary/5 py-0">
          <CardHeader className="gap-2 border-b bg-background/70 py-4">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1.5">
                <div className="flex items-center gap-2">
                  <div className="rounded-lg bg-primary/10 p-2 text-primary">
                    <MapPin className="h-4 w-4" />
                  </div>
                  <CardTitle className="text-base">Sucursal activa</CardTitle>
                </div>
              </div>
              <Badge variant="secondary">{activeBranches.length} sucursales</Badge>
            </div>
          </CardHeader>
          <CardContent className="pb-4">
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="outline" className="rounded-full px-3 py-1">
                  {selectedBranch?.isPrimary ? "Sucursal principal" : "Sucursal secundaria"}
                </Badge>
                {selectedBranch?.googleCalendarConnected ? (
                  <Badge className="rounded-full bg-emerald-600 px-3 py-1 text-white hover:bg-emerald-600">
                    <CheckCircle2 className="h-3 w-3" />
                    Google conectado
                  </Badge>
                ) : (
                  <Badge variant="outline" className="rounded-full px-3 py-1">
                    Sin Google conectado
                  </Badge>
                )}
              </div>

              <div className="max-w-sm space-y-1.5">
                <label className="text-sm font-medium">Sucursal</label>
                <Select value={selectedBranchId} onValueChange={setSelectedBranchId}>
                  <SelectTrigger className="h-11 bg-background">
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

              <p className="text-sm font-medium">{selectedBranch?.name ?? "Sin sucursal seleccionada"}</p>
            </div>
          </CardContent>
        </Card>

        <Card className="gap-3 py-0">
          <CardHeader className="gap-2 border-b py-4">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1.5">
                <div className="flex items-center gap-2">
                  <div className="rounded-lg bg-primary/10 p-2 text-primary">
                    <CalendarSync className="h-4 w-4" />
                  </div>
                  <CardTitle className="text-base">Google Calendar</CardTitle>
                </div>
              </div>
              {selectedBranch?.googleCalendarConnected ? (
                <Badge className="rounded-full bg-emerald-600 px-3 py-1 text-white hover:bg-emerald-600">
                  <Sparkles className="h-3 w-3" />
                  Activo
                </Badge>
              ) : (
                <Badge variant="outline" className="rounded-full px-3 py-1">Pendiente</Badge>
              )}
            </div>
          </CardHeader>
          <CardContent className="pb-4">
            {!googleConfigured ? (
              <div className="rounded-xl border border-dashed p-3 text-sm text-muted-foreground">
                Configura <code>NEXT_PUBLIC_GOOGLE_CLIENT_ID</code> para habilitar la sincronización con Google Calendar.
              </div>
            ) : (
              <div className="space-y-3">
                <div className="flex flex-wrap gap-2">
                  <Button type="button" size="sm" onClick={async () => void await handleConnectGoogle()} disabled={googleLoading || !selectedBranch}>
                    {googleLoading ? <RefreshCw className="mr-2 h-4 w-4 animate-spin" /> : <CalendarSync className="mr-2 h-4 w-4" />}
                    {selectedBranch?.googleCalendarConnected ? "Reconectar Google" : "Conectar Google"}
                  </Button>
                  {selectedBranch?.googleCalendarConnected ? (
                    <Button type="button" size="sm" variant="outline" onClick={async () => void await handleDisconnectGoogle()} disabled={googleLoading}>
                      <Link2Off className="mr-2 h-4 w-4" />
                      Desconectar
                    </Button>
                  ) : null}
                  {selectedBranch?.googleCalendarConnected ? (
                    <Button type="button" size="sm" variant="secondary" onClick={() => void handleBackfillBranchAppointments()} disabled={googleLoading}>
                      {googleLoading ? <RefreshCw className="mr-2 h-4 w-4 animate-spin" /> : <RefreshCw className="mr-2 h-4 w-4" />}
                      Sincronizar turnos previos
                    </Button>
                  ) : null}
                </div>

                {selectedBranch?.googleCalendarConnected && googleCalendars.length > 0 ? (
                  <div className="space-y-2">
                    <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                      Calendario vinculado
                    </p>
                    <p className="text-sm font-medium">
                      {selectedBranch.googleCalendarSummary ?? "Sin calendario seleccionado"}
                    </p>
                  </div>
                ) : (
                  <div className="rounded-xl border border-dashed p-3 text-sm text-muted-foreground">
                    Conectá Google para esta sucursal.
                  </div>
                )}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {pendingError && <DataLoadState error={pendingError} onRetry={retryPending} />}
      <CalendarView
        branchId={selectedBranchId}
        onSelectSlot={handleSelectSlot}
        onSelectAppointment={handleSelectAppointment}
      />

      <AppointmentForm
        open={formOpen}
        onOpenChange={setFormOpen}
        appointment={editingAppointment}
        defaultDate={defaultDate}
        defaultTime={defaultTime}
        currentBranchId={editingAppointment?.branchId ?? selectedBranchId}
        onSubmit={handleSubmit}
        onDelete={
          editingAppointment
            ? handleDeleteAppointment
            : undefined
        }
      />

      {canManageOnlineRequests ? (
        <PendingRequestsDialog
          open={pendingDialogOpen}
          onOpenChange={setPendingDialogOpen}
          appointments={pendingAppointments}
          patients={patients}
          branches={branches}
          onApprove={async (appointment) => void await handleApprovePendingAppointment(appointment)}
          onReject={async (appointment) => void await handleRejectPendingAppointment(appointment)}
          onEdit={handleOpenPendingAppointment}
        />
      ) : null}
    </div>
  )
}
