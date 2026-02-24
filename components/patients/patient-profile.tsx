"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { ArrowLeft, Phone, Mail, MapPin, Calendar, Paperclip, FileImage, FileText, Pencil } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { StatusBadge } from "@/components/shared/status-badge"
import { ClinicalHistory } from "./clinical-history"
import { PatientForm } from "./patient-form"
import type { PatientFormData } from "./patient-form"
import { useClinic } from "@/lib/store"
import { format, parseISO, differenceInYears, isValid } from "date-fns"
import { es } from "date-fns/locale"
import { toast } from "sonner"
import type { Patient, Session } from "@/lib/types"
import Link from "next/link"

interface PatientProfileProps {
  patient: Patient
}

export function PatientProfile({ patient }: PatientProfileProps) {
  const router = useRouter()
  const { updatePatient, updateSession, getPatientSessions, getPatientPayments } = useClinic()
  const [activeTab, setActiveTab] = useState("historia")
  const [editingSession, setEditingSession] = useState<Session | null>(null)
  const [sessionForm, setSessionForm] = useState({
    date: "",
    duration: 45,
    type: "Sesion de tratamiento",
    objectives: "",
    techniques: "",
    evolution: "",
    notes: "",
  })

  const sessions = getPatientSessions(patient.id)
  const payments = getPatientPayments(patient.id)
  const age = differenceInYears(new Date(), parseISO(patient.dateOfBirth))
  const patientAttachments = Array.isArray(patient.attachments) ? patient.attachments : []

  const formatSafeDate = (value: string) => {
    const parsed = parseISO(value)
    if (!isValid(parsed)) return value
    return format(parsed, "d MMM yyyy", { locale: es })
  }

  const openEditSession = (session: Session) => {
    setEditingSession(session)
    setSessionForm({
      date: session.date,
      duration: session.duration,
      type: session.type,
      objectives: session.objectives ?? "",
      techniques: session.techniques ?? "",
      evolution: session.evolution ?? "",
      notes: session.notes ?? "",
    })
  }

  const saveEditedSession = () => {
    if (!editingSession) return

    updateSession(editingSession.id, {
      date: sessionForm.date,
      duration: Number(sessionForm.duration) || 0,
      type: sessionForm.type,
      objectives: sessionForm.objectives,
      techniques: sessionForm.techniques,
      evolution: sessionForm.evolution,
      notes: sessionForm.notes,
    })
    toast.success("Sesion actualizada correctamente")
    setEditingSession(null)
  }

  const handleEditSubmit = (data: PatientFormData) => {
    updatePatient(patient.id, {
      ...data,
      emergencyContact: {
        name: data.emergencyContactName,
        phone: data.emergencyContactPhone,
        relationship: data.emergencyContactRelationship,
      },
    })
    toast.success("Paciente actualizado correctamente")
    setActiveTab("historia")
  }

  return (
    <div className="flex flex-col gap-6">
      {/* Header */}
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="icon" onClick={() => router.push("/pacientes")}>
          <ArrowLeft className="h-4 w-4" />
        </Button>
        <div className="flex flex-1 flex-wrap items-center gap-4">
          <Avatar className="h-14 w-14">
            <AvatarFallback className="bg-primary/10 text-primary text-lg font-semibold">
              {patient.firstName[0]}{patient.lastName[0]}
            </AvatarFallback>
          </Avatar>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-bold text-foreground">
                {patient.firstName} {patient.lastName}
              </h1>
              <StatusBadge status={patient.status} />
            </div>
            <p className="text-sm text-muted-foreground">
              Cedula: {patient.cedula} | {age} anos | {patient.gender}
            </p>
          </div>
        </div>
      </div>

      {/* Quick Info Cards */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardContent className="flex items-center gap-3 p-4">
            <Phone className="h-4 w-4 text-muted-foreground" />
            <div>
              <p className="text-xs text-muted-foreground">Telefono</p>
              <p className="text-sm font-medium">{patient.phone}</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center gap-3 p-4">
            <Mail className="h-4 w-4 text-muted-foreground" />
            <div>
              <p className="text-xs text-muted-foreground">Email</p>
              <p className="text-sm font-medium truncate">{patient.email || "No registrado"}</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center gap-3 p-4">
            <MapPin className="h-4 w-4 text-muted-foreground" />
            <div>
              <p className="text-xs text-muted-foreground">Direccion</p>
              <p className="text-sm font-medium truncate">{patient.address || "No registrada"}</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center gap-3 p-4">
            <Calendar className="h-4 w-4 text-muted-foreground" />
            <div>
              <p className="text-xs text-muted-foreground">Paciente desde</p>
              <p className="text-sm font-medium">
                {format(parseISO(patient.createdAt), "d MMM yyyy", { locale: es })}
              </p>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Diagnosis Card */}
      <Card>
        <CardContent className="p-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-1">Diagnostico</p>
              <p className="text-sm">{patient.diagnosis || "Sin diagnostico registrado"}</p>
            </div>
            <div>
              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-1">Derivado por</p>
              <p className="text-sm">{patient.referredBy || "No especificado"}</p>
            </div>
            <div>
              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-1">Alergias</p>
              <p className="text-sm">{patient.allergies || "Ninguna conocida"}</p>
            </div>
            <div>
              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-1">Medicacion actual</p>
              <p className="text-sm">{patient.currentMedications || "Ninguna"}</p>
            </div>
          </div>

          <div className="mt-4">
            <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-2">Documentos del paciente</p>
            {patientAttachments.length === 0 ? (
              <p className="text-sm text-muted-foreground">No hay documentos cargados</p>
            ) : (
              <div className="flex flex-col gap-2">
                {patientAttachments.map((att) => (
                  <a
                    key={att.id}
                    href={att.url}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center justify-between rounded-md border bg-muted/40 px-3 py-2 text-sm hover:bg-muted"
                  >
                    <span className="flex items-center gap-2">
                      {att.type === "pdf" ? (
                        <FileText className="h-4 w-4 text-muted-foreground" />
                      ) : (
                        <FileImage className="h-4 w-4 text-muted-foreground" />
                      )}
                      {att.name}
                    </span>
                    <Paperclip className="h-4 w-4 text-muted-foreground" />
                  </a>
                ))}
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList>
          <TabsTrigger value="historia">Historia clinica</TabsTrigger>
          <TabsTrigger value="sesiones">Sesiones ({sessions.length})</TabsTrigger>
          <TabsTrigger value="pagos">Pagos ({payments.length})</TabsTrigger>
          <TabsTrigger value="datos">Editar datos</TabsTrigger>
        </TabsList>

        <TabsContent value="historia" className="mt-4">
          <ClinicalHistory patientId={patient.id} />
        </TabsContent>

        <TabsContent value="sesiones" className="mt-4">
          <div className="flex flex-col gap-3">
            {sessions.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">No hay sesiones registradas</p>
            ) : (
              sessions.map((session) => (
                <Card key={session.id}>
                  <CardContent className="p-4">
                    <div className="flex items-start justify-between gap-4">
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold">
                          {formatSafeDate(session.date)} - {session.type}
                        </p>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          {session.duration} minutos
                          {session.templateUsed ? ` | Plantilla: ${session.templateUsed}` : ""}
                        </p>
                      </div>
                      <Button size="sm" variant="outline" onClick={() => openEditSession(session)}>
                        <Pencil className="mr-1.5 h-3.5 w-3.5" />
                        Editar sesion
                      </Button>
                    </div>

                    {session.objectives && (
                      <div className="mt-3">
                        <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Objetivos</p>
                        <p className="text-sm text-foreground">{session.objectives}</p>
                      </div>
                    )}
                    {session.techniques && (
                      <div className="mt-2">
                        <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Tecnicas</p>
                        <p className="text-sm text-foreground">{session.techniques}</p>
                      </div>
                    )}
                    {session.evolution && (
                      <div className="mt-2">
                        <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Evolucion</p>
                        <p className="text-sm text-foreground">{session.evolution}</p>
                      </div>
                    )}
                    {session.notes && (
                      <div className="mt-2">
                        <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Notas</p>
                        <p className="text-sm text-muted-foreground">{session.notes}</p>
                      </div>
                    )}

                    {Array.isArray(session.attachments) && session.attachments.length > 0 && (
                      <div className="mt-3 flex flex-wrap gap-2">
                        {session.attachments.map((att) => (
                          <a
                            key={att.id}
                            href={att.url}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1.5 rounded-md bg-muted px-2.5 py-1.5 text-xs hover:underline"
                          >
                            <Paperclip className="h-3 w-3 text-muted-foreground" />
                            {att.name}
                          </a>
                        ))}
                      </div>
                    )}
                  </CardContent>
                </Card>
              ))
            )}
          </div>
        </TabsContent>

        <TabsContent value="pagos" className="mt-4">
          <div className="flex flex-col gap-3">
            {payments.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">No hay pagos registrados</p>
            ) : (
              payments.map((payment) => (
                <Card key={payment.id}>
                  <CardContent className="flex items-center justify-between p-4">
                    <div>
                      <p className="text-sm font-medium">{payment.description}</p>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        {format(parseISO(payment.date), "d MMM yyyy", { locale: es })} | {payment.method}
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <StatusBadge status={payment.status} />
                      <span className="text-sm font-semibold">${payment.amount.toLocaleString("es-AR")}</span>
                    </div>
                  </CardContent>
                </Card>
              ))
            )}
          </div>
        </TabsContent>

        <TabsContent value="datos" className="mt-4">
          <PatientForm
            patient={patient}
            onSubmit={handleEditSubmit}
            onCancel={() => setActiveTab("historia")}
          />
        </TabsContent>
      </Tabs>

      <Dialog open={!!editingSession} onOpenChange={(open) => !open && setEditingSession(null)}>
        <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Editar sesion</DialogTitle>
          </DialogHeader>

          <div className="flex flex-col gap-4">
            <div className="grid grid-cols-3 gap-3">
              <div className="flex flex-col gap-1.5">
                <Label>Fecha *</Label>
                <Input
                  type="date"
                  value={sessionForm.date}
                  onChange={(e) => setSessionForm((prev) => ({ ...prev, date: e.target.value }))}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label>Duracion *</Label>
                <Input
                  type="number"
                  min={1}
                  value={sessionForm.duration}
                  onChange={(e) => setSessionForm((prev) => ({ ...prev, duration: Number(e.target.value) }))}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label>Tipo *</Label>
                <Select
                  value={sessionForm.type}
                  onValueChange={(value) => setSessionForm((prev) => ({ ...prev, type: value }))}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Sesion de tratamiento">Sesion de tratamiento</SelectItem>
                    <SelectItem value="Evaluacion inicial">Evaluacion inicial</SelectItem>
                    <SelectItem value="Control">Control</SelectItem>
                    <SelectItem value="Alta">Alta</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <Label>Objetivos</Label>
              <Textarea
                rows={2}
                value={sessionForm.objectives}
                onChange={(e) => setSessionForm((prev) => ({ ...prev, objectives: e.target.value }))}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label>Tecnicas</Label>
              <Textarea
                rows={2}
                value={sessionForm.techniques}
                onChange={(e) => setSessionForm((prev) => ({ ...prev, techniques: e.target.value }))}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label>Evolucion</Label>
              <Textarea
                rows={2}
                value={sessionForm.evolution}
                onChange={(e) => setSessionForm((prev) => ({ ...prev, evolution: e.target.value }))}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label>Notas</Label>
              <Textarea
                rows={2}
                value={sessionForm.notes}
                onChange={(e) => setSessionForm((prev) => ({ ...prev, notes: e.target.value }))}
              />
            </div>

            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setEditingSession(null)}>
                Cancelar
              </Button>
              <Button type="button" onClick={saveEditedSession}>
                Guardar cambios
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
