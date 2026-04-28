"use client"

import { useEffect, useMemo, useState } from "react"
import { CalendarSync, Link2Off, Plus, RefreshCw } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { PageHeader } from "@/components/shared/page-header"
import { CalendarView } from "@/components/appointments/calendar-view"
import { AppointmentForm } from "@/components/appointments/appointment-form"
import { useClinic } from "@/lib/store"
import { toast } from "sonner"
import type { Appointment } from "@/lib/types"
import {
  createGoogleCalendarEvent,
  deleteGoogleCalendarEvent,
  isGoogleCalendarConfigured,
  listGoogleCalendars,
  requestGoogleCalendarAccessToken,
  revokeGoogleCalendarAccess,
  updateGoogleCalendarEvent,
  type GoogleCalendarAccessToken,
  type GoogleCalendarEventInput,
  type GoogleCalendarListEntry,
} from "@/lib/google-calendar"

const GOOGLE_CALENDAR_STORAGE_KEY = "kinesioapp_google_calendar_selection"
const GOOGLE_CALENDAR_TOKEN_STORAGE_KEY = "kinesioapp_google_calendar_token"

type StoredGoogleCalendarSelection = {
  id: string
  summary: string
}

type StoredGoogleCalendarToken = GoogleCalendarAccessToken

export default function AgendaPage() {
  const { addAppointment, updateAppointment, deleteAppointment, branches, patients } = useClinic()
  const activeBranches = useMemo(() => branches.filter((branch) => branch.isActive), [branches])
  const [formOpen, setFormOpen] = useState(false)
  const [editingAppointment, setEditingAppointment] = useState<Appointment | undefined>()
  const [defaultDate, setDefaultDate] = useState<string>()
  const [defaultTime, setDefaultTime] = useState<string>()
  const [selectedBranchId, setSelectedBranchId] = useState("")
  const [googleCalendars, setGoogleCalendars] = useState<GoogleCalendarListEntry[]>([])
  const [selectedGoogleCalendarId, setSelectedGoogleCalendarId] = useState("")
  const [selectedGoogleCalendarSummary, setSelectedGoogleCalendarSummary] = useState("")
  const [googleAccessToken, setGoogleAccessToken] = useState<string | null>(null)
  const [googleAccessTokenExpiresAt, setGoogleAccessTokenExpiresAt] = useState<number | null>(null)
  const [googleLoading, setGoogleLoading] = useState(false)
  const googleConfigured = isGoogleCalendarConfigured()

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(GOOGLE_CALENDAR_STORAGE_KEY)
      if (!raw) return
      const parsed = JSON.parse(raw) as StoredGoogleCalendarSelection
      if (parsed.id) {
        setSelectedGoogleCalendarId(parsed.id)
        setSelectedGoogleCalendarSummary(parsed.summary ?? "")
      }
    } catch {
      window.localStorage.removeItem(GOOGLE_CALENDAR_STORAGE_KEY)
    }
  }, [])

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(GOOGLE_CALENDAR_TOKEN_STORAGE_KEY)
      if (!raw) return

      const parsed = JSON.parse(raw) as StoredGoogleCalendarToken
      if (!parsed.accessToken || !parsed.expiresAt || parsed.expiresAt <= Date.now()) {
        window.localStorage.removeItem(GOOGLE_CALENDAR_TOKEN_STORAGE_KEY)
        return
      }

      setGoogleAccessToken(parsed.accessToken)
      setGoogleAccessTokenExpiresAt(parsed.expiresAt)
    } catch {
      window.localStorage.removeItem(GOOGLE_CALENDAR_TOKEN_STORAGE_KEY)
    }
  }, [])

  useEffect(() => {
    const defaultBranchId = activeBranches[0]?.id
    if (!defaultBranchId) return

    const selectedBranchStillExists = activeBranches.some((branch) => branch.id === selectedBranchId)
    if (!selectedBranchId || !selectedBranchStillExists) {
      setSelectedBranchId(defaultBranchId)
    }
  }, [activeBranches, selectedBranchId])

  const persistGoogleCalendarSelection = (calendarId: string, summary: string) => {
    setSelectedGoogleCalendarId(calendarId)
    setSelectedGoogleCalendarSummary(summary)
    if (!calendarId) {
      window.localStorage.removeItem(GOOGLE_CALENDAR_STORAGE_KEY)
      return
    }

    window.localStorage.setItem(
      GOOGLE_CALENDAR_STORAGE_KEY,
      JSON.stringify({ id: calendarId, summary }),
    )
  }

  const persistGoogleAccessToken = (token: GoogleCalendarAccessToken | null) => {
    setGoogleAccessToken(token?.accessToken ?? null)
    setGoogleAccessTokenExpiresAt(token?.expiresAt ?? null)

    if (!token) {
      window.localStorage.removeItem(GOOGLE_CALENDAR_TOKEN_STORAGE_KEY)
      return
    }

    window.localStorage.setItem(GOOGLE_CALENDAR_TOKEN_STORAGE_KEY, JSON.stringify(token))
  }

  const ensureGoogleAccess = async (currentAccessToken?: string | null) => {
    const cachedAccessToken = currentAccessToken ?? googleAccessToken
    if (cachedAccessToken && googleAccessTokenExpiresAt && googleAccessTokenExpiresAt > Date.now()) {
      return cachedAccessToken
    }

    const token = await requestGoogleCalendarAccessToken(cachedAccessToken)
    persistGoogleAccessToken(token)
    return token.accessToken
  }

  const handleConnectGoogle = async () => {
    if (!googleConfigured) {
      toast.error("Falta configurar NEXT_PUBLIC_GOOGLE_CLIENT_ID para usar Google Calendar")
      return
    }

    setGoogleLoading(true)
    try {
      const accessToken = await ensureGoogleAccess()
      const calendars = await listGoogleCalendars(accessToken)
      setGoogleCalendars(calendars)

      const selectedCalendar =
        calendars.find((calendar) => calendar.id === selectedGoogleCalendarId)
        ?? calendars[0]

      if (selectedCalendar) {
        persistGoogleCalendarSelection(selectedCalendar.id, selectedCalendar.summary)
        toast.success("Google Calendar conectado")
      } else {
        toast.error("La cuenta no tiene calendarios editables disponibles")
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo conectar Google Calendar")
    } finally {
      setGoogleLoading(false)
    }
  }

  const handleDisconnectGoogle = async () => {
    if (googleAccessToken) {
      await revokeGoogleCalendarAccess(googleAccessToken)
    }
    persistGoogleAccessToken(null)
    setGoogleCalendars([])
    persistGoogleCalendarSelection("", "")
    toast.success("Google Calendar desconectado")
  }

  const handleGoogleCalendarChange = (calendarId: string) => {
    const calendar = googleCalendars.find((item) => item.id === calendarId)
    persistGoogleCalendarSelection(calendarId, calendar?.summary ?? "")
  }

  useEffect(() => {
    if (!googleAccessToken) return
    if (googleCalendars.length > 0) return

    let cancelled = false

    const loadCalendars = async () => {
      try {
        const calendars = await listGoogleCalendars(googleAccessToken)
        if (cancelled) return
        setGoogleCalendars(calendars)

        if (!selectedGoogleCalendarId && calendars[0]) {
          persistGoogleCalendarSelection(calendars[0].id, calendars[0].summary)
        }
      } catch {
        // Deja que el usuario refresque manualmente si el token ya no sirve.
      }
    }

    void loadCalendars()

    return () => {
      cancelled = true
    }
  }, [googleAccessToken, googleCalendars.length, selectedGoogleCalendarId])

  const buildGoogleEventInput = (appointment: Appointment): GoogleCalendarEventInput => {
    const patient = patients.find((item) => item.id === appointment.patientId)
    const branch = branches.find((item) => item.id === appointment.branchId)
    const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || "America/Montevideo"
    const summary = patient
      ? `${patient.firstName} ${patient.lastName} - ${appointment.type}`
      : appointment.type
    const details = [
      appointment.professionalName ? `Profesional: ${appointment.professionalName}` : "",
      branch?.name ? `Sucursal: ${branch.name}` : "",
      appointment.status !== "programado" ? `Estado: ${appointment.status}` : "",
      appointment.notes ? `Notas: ${appointment.notes}` : "",
    ].filter(Boolean)

    return {
      summary,
      description: details.join("\n"),
      start: {
        dateTime: `${appointment.date}T${appointment.startTime}:00`,
        timeZone,
      },
      end: {
        dateTime: `${appointment.date}T${appointment.endTime}:00`,
        timeZone,
      },
    }
  }

  const syncAppointmentToGoogle = async (appointment: Appointment) => {
    const targetCalendarId = appointment.googleCalendarId || selectedGoogleCalendarId
    if (!targetCalendarId) return false

    if (appointment.status === "cancelado") {
      if (!appointment.googleCalendarId || !appointment.googleEventId) {
        return false
      }

      const accessToken = await ensureGoogleAccess()
      if (appointment.googleCalendarId && appointment.googleEventId) {
        await deleteGoogleCalendarEvent(accessToken, appointment.googleCalendarId, appointment.googleEventId)
        updateAppointment(appointment.id, {
          googleCalendarId: undefined,
          googleEventId: undefined,
        })
      }
      return true
    }

    const accessToken = await ensureGoogleAccess()
    const eventPayload = buildGoogleEventInput(appointment)

    if (appointment.googleCalendarId && appointment.googleEventId) {
      await updateGoogleCalendarEvent(
        accessToken,
        appointment.googleCalendarId,
        appointment.googleEventId,
        eventPayload,
      )
      return true
    }

    const createdEvent = await createGoogleCalendarEvent(accessToken, targetCalendarId, eventPayload)
    updateAppointment(appointment.id, {
      googleCalendarId: targetCalendarId,
      googleEventId: createdEvent.id,
    })
    return true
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

  const handleSubmit = async (data: {
    branchId: string
    patientId: string
    professionalName: string
    date: string
    startTime: string
    endTime: string
    type: string
    status: "programado" | "realizado" | "cancelado" | "no_asistio"
    notes: string
  }) => {
    if (editingAppointment) {
      updateAppointment(editingAppointment.id, data)
      const nextAppointment: Appointment = { ...editingAppointment, ...data }
      try {
        const synced = await syncAppointmentToGoogle(nextAppointment)
        toast.success(synced ? "Turno actualizado y sincronizado con Google" : "Turno actualizado")
      } catch (error) {
        toast.error(error instanceof Error ? `Turno actualizado, pero Google fallo: ${error.message}` : "Turno actualizado, pero no se pudo sincronizar con Google")
      }
    } else {
      const appointment = addAppointment(data)
      try {
        const synced = await syncAppointmentToGoogle(appointment)
        toast.success(synced ? "Turno creado y sincronizado con Google" : "Turno creado")
      } catch (error) {
        toast.error(error instanceof Error ? `Turno creado, pero Google fallo: ${error.message}` : "Turno creado, pero no se pudo sincronizar con Google")
      }
    }
  }

  const handleDeleteAppointment = async () => {
    if (!editingAppointment) return

    const appointment = editingAppointment
    deleteAppointment(appointment.id)
    setFormOpen(false)
    setEditingAppointment(undefined)

    try {
      if (appointment.googleCalendarId && appointment.googleEventId) {
        const accessToken = await ensureGoogleAccess()
        await deleteGoogleCalendarEvent(accessToken, appointment.googleCalendarId, appointment.googleEventId)
      }
      toast.success("Turno eliminado")
    } catch (error) {
      toast.error(error instanceof Error ? `Turno eliminado localmente, pero Google fallo: ${error.message}` : "Turno eliminado localmente, pero no se pudo quitar de Google")
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Agenda" description="Calendario de turnos y citas">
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

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <CalendarSync className="h-4 w-4" />
            Google Calendar
          </CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          {!googleConfigured ? (
            <p className="text-sm text-muted-foreground">
              Configura <code>NEXT_PUBLIC_GOOGLE_CLIENT_ID</code> para habilitar la sincronizacion con Google Calendar.
            </p>
          ) : (
            <>
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <Button type="button" variant="outline" onClick={() => void handleConnectGoogle()} disabled={googleLoading}>
                  {googleLoading ? <RefreshCw className="mr-2 h-4 w-4 animate-spin" /> : <CalendarSync className="mr-2 h-4 w-4" />}
                  {googleCalendars.length > 0 ? "Actualizar calendarios" : "Conectar Google"}
                </Button>
                {(selectedGoogleCalendarId || googleCalendars.length > 0) && (
                  <Button type="button" variant="ghost" onClick={() => void handleDisconnectGoogle()}>
                    <Link2Off className="mr-2 h-4 w-4" />
                    Desconectar
                  </Button>
                )}
              </div>

              {googleCalendars.length > 0 && (
                <div className="flex max-w-md flex-col gap-1.5">
                  <label className="text-sm font-medium">Calendario de destino</label>
                  <Select value={selectedGoogleCalendarId} onValueChange={handleGoogleCalendarChange}>
                    <SelectTrigger>
                      <SelectValue placeholder="Seleccionar calendario" />
                    </SelectTrigger>
                    <SelectContent>
                      {googleCalendars.map((calendar) => (
                        <SelectItem key={calendar.id} value={calendar.id}>
                          {calendar.summary}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}

              <p className="text-xs text-muted-foreground">
                Los turnos creados, editados o eliminados desde esta agenda se exportan hacia Google Calendar. No se traen cambios desde Google al sistema en esta primera version.
                {selectedGoogleCalendarSummary ? ` Calendario actual: ${selectedGoogleCalendarSummary}.` : ""}
              </p>
            </>
          )}
        </CardContent>
      </Card>

      <div className="flex max-w-sm flex-col gap-1.5">
        <label className="text-sm font-medium">Sucursal</label>
        <Select value={selectedBranchId} onValueChange={setSelectedBranchId}>
          <SelectTrigger>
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
    </div>
  )
}
