"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { ArrowLeft, Phone, Mail, MapPin, Calendar, Paperclip, FileImage, FileText, FileDown, FilePlus2, Eye } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Card, CardContent } from "@/components/ui/card"
import { StatusBadge } from "@/components/shared/status-badge"
import { ClinicalHistory } from "./clinical-history"
import { PatientForm } from "./patient-form"
import type { PatientFormData } from "./patient-form"
import { useClinic } from "@/lib/store"
import { format, parseISO, differenceInYears, isValid } from "date-fns"
import { es } from "date-fns/locale"
import { toast } from "sonner"
import type { Patient, PatientReport, Session } from "@/lib/types"
import Link from "next/link"
import { formatMeasurementLabel, getMeasurementComparisonsBySession } from "@/lib/session-measurements"
import { PatientReportDialog } from "./patient-report-dialog"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { getPackageUsage, isPackagePayment } from "@/lib/payment-packages"
import { Badge } from "@/components/ui/badge"
import { getSessionCategory, getSessionSubcategory } from "@/lib/session-taxonomy"
import { DentalRecordSummary } from "./dental-record-summary"
import { DentalOdontogramEditor } from "./dental-odontogram-editor"
import { DentalTreatmentPlanner } from "./dental-treatment-planner"
import { getClinicSpecialtyConfig } from "@/lib/clinic-specialties"

interface PatientProfileProps {
  patient: Patient
  initialTab?: "historia" | "sesiones" | "pagos" | "informes" | "datos" | "odontologia"
}

type PatientTab = "historia" | "sesiones" | "pagos" | "informes" | "datos" | "odontologia"

export function PatientProfile({ patient, initialTab = "historia" }: PatientProfileProps) {
  const router = useRouter()
  const { clinic, updatePatient, getPatientSessions, getPatientPayments, addPatientReport, getPatientReports, exerciseCategories, exerciseSubcategories } = useClinic()
  const isDentalClinic = clinic.clinicType === "dental"
  const specialty = getClinicSpecialtyConfig(clinic.clinicType)
  const [activeTab, setActiveTab] = useState<PatientTab>(initialTab)
  const [selectedSession, setSelectedSession] = useState<Session | null>(null)
  const [reportDialogOpen, setReportDialogOpen] = useState(false)

  const sessions = getPatientSessions(patient.id)
  const payments = getPatientPayments(patient.id)
  const reports = getPatientReports(patient.id)
  const measurementComparisons = getMeasurementComparisonsBySession(sessions)
  const age = differenceInYears(new Date(), parseISO(patient.dateOfBirth))
  const patientAttachments = Array.isArray(patient.attachments) ? patient.attachments : []

  useEffect(() => {
    setActiveTab(initialTab)
  }, [initialTab])

  const formatPaymentMethod = (method: string, cardType?: string, cardBrand?: string) => {
    if (method === "tarjeta") {
      const label = cardType === "credito" ? "Tarjeta de credito" : cardType === "debito" ? "Tarjeta de debito" : "Tarjeta"
      return cardBrand ? `${label} - ${cardBrand}` : label
    }
    if (method === "transferencia") return "Transferencia"
    if (method === "efectivo") return "Efectivo"
    if (method === "seguro") return "Seguro"
    return method
  }

  const formatSafeDate = (value: string) => {
    const parsed = parseISO(value)
    if (!isValid(parsed)) return value
    return format(parsed, "d MMM yyyy", { locale: es })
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

  const escapeHtml = (value: string) =>
    value
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
      .replaceAll("'", "&#39;")

  const renderText = (value: string | undefined, fallback = "No registrado") =>
    escapeHtml((value || "").trim() || fallback).replaceAll("\n", "<br/>")

  const getSessionMeasurements = (session: Session) => {
    const comparedMeasurements = measurementComparisons.get(session.id) ?? []
    if (comparedMeasurements.length > 0) return comparedMeasurements

    return (session.measurements ?? []).map((measurement) => ({
      ...measurement,
      delta: undefined,
    }))
  }

  const openPrintHtml = (html: string) => {
    const printWindow = window.open("", "_blank")
    if (!printWindow) {
      toast.error("No se pudo abrir la vista de impresion. Habilita pop-ups e intenta de nuevo.")
      return
    }

    printWindow.document.open()
    printWindow.document.write(html)
    printWindow.document.close()
    printWindow.focus()
    printWindow.print()
  }

  const buildPatientReportHtml = (report: Pick<PatientReport, "date" | "diagnosis" | "additionalDetails" | "attachments">) => `
    <!doctype html>
    <html lang="es">
      <head>
        <meta charset="utf-8" />
        <title>Informe - ${escapeHtml(`${patient.firstName} ${patient.lastName}`)}</title>
        <style>
          body { font-family: Arial, sans-serif; padding: 24px; color: #111827; }
          h1 { margin: 0 0 8px; font-size: 22px; }
          h2 { margin: 24px 0 8px; font-size: 18px; border-bottom: 1px solid #e5e7eb; padding-bottom: 6px; }
          p { margin: 6px 0; line-height: 1.45; font-size: 13px; }
          .meta { color: #4b5563; font-size: 12px; margin-bottom: 14px; }
          .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 8px 18px; }
          .section { border: 1px solid #e5e7eb; border-radius: 8px; padding: 12px; margin-top: 12px; }
          ul { padding-left: 18px; }
        </style>
      </head>
      <body>
        <h1>Informe para paciente</h1>
        <div class="meta">Emitido el ${escapeHtml(formatSafeDate(report.date))}</div>

        <h2>Datos del paciente</h2>
        <div class="grid">
          <p><strong>Nombre:</strong> ${escapeHtml(`${patient.firstName} ${patient.lastName}`)}</p>
          <p><strong>Cédula:</strong> ${escapeHtml(patient.cedula)}</p>
          <p><strong>Telefono:</strong> ${renderText(patient.phone)}</p>
          <p><strong>Email:</strong> ${renderText(patient.email, "No registrado")}</p>
          <p><strong>Diagnostico base:</strong> ${renderText(patient.diagnosis, "Sin diagnostico registrado")}</p>
          <p><strong>Contraindicaciones:</strong> ${renderText(patient.contraindications, "No tiene.")}</p>
        </div>

        <div class="section">
          <h2>Diagnostico</h2>
          <p>${renderText(report.diagnosis, "Sin diagnostico adicional")}</p>
        </div>

        <div class="section">
          <h2>Detalles adicionales</h2>
          <p>${renderText(report.additionalDetails, "Sin detalles adicionales")}</p>
        </div>

        <div class="section">
          <h2>Adjuntos</h2>
          ${
            report.attachments.length === 0
              ? "<p>Sin adjuntos.</p>"
              : `<ul>${report.attachments.map((attachment) => `<li>${escapeHtml(attachment.name)}</li>`).join("")}</ul>`
          }
        </div>
      </body>
    </html>
  `

  const handleCreatePatientReport = async (reportData: Omit<PatientReport, "id" | "clinicId" | "patientId" | "createdAt"> & { attachments: PatientReport["attachments"] }) => {
    const created = await addPatientReport({
      patientId: patient.id,
      date: reportData.date,
      diagnosis: reportData.diagnosis,
      additionalDetails: reportData.additionalDetails,
      attachments: reportData.attachments,
    })
    toast.success("Informe creado correctamente")
    openPrintHtml(buildPatientReportHtml(created))
    setActiveTab("informes")
  }

  const handleExportClinicalHistory = () => {
    const patientName = `${patient.firstName} ${patient.lastName}`
    const measurementRows = sessions.flatMap((session, index) =>
      getSessionMeasurements(session).map((measurement) => ({
        sessionLabel: `Sesion ${index + 1}`,
        sessionDate: session.date,
        ...measurement,
      })),
    )
    const renderedSessions = sessions.length === 0
      ? `<p>No hay sesiones registradas.</p>`
      : sessions
          .map((session, index) => {
            const sessionMeasurements = getSessionMeasurements(session)
            return `
            <section class="session">
              <h3>Sesion ${index + 1}: ${escapeHtml(formatSafeDate(session.date))} - ${escapeHtml(session.type)}</h3>
              <p><strong>Duracion:</strong> ${escapeHtml(String(session.duration))} minutos</p>
              <p><strong>Categoria clinica:</strong> ${escapeHtml([
                getSessionCategory(session, exerciseCategories)?.name,
                getSessionSubcategory(session, exerciseSubcategories)?.name,
              ].filter(Boolean).join(" / ") || "Sin categoria clinica")}</p>
              <p><strong>Objetivos:</strong><br/>${renderText(session.objectives, "Sin objetivos registrados")}</p>
              <p><strong>Tecnicas:</strong><br/>${renderText(session.techniques, "Sin tecnicas registradas")}</p>
              <p><strong>Evolucion:</strong><br/>${renderText(session.evolution, "Sin evolucion registrada")}</p>
              <p><strong>Notas:</strong><br/>${renderText(session.notes, "Sin notas")}</p>
              ${
                sessionMeasurements.length > 0
                  ? `
                    <p><strong>Rangos articulares:</strong></p>
                    <ul>
                      ${sessionMeasurements
                        .map(
                          (measurement) => `
                            <li>
                              ${escapeHtml(formatMeasurementLabel(measurement))}: ${escapeHtml(String(measurement.valueDegrees))} grados
                              ${
                                typeof measurement.delta === "number"
                                  ? ` (${measurement.delta > 0 ? "+" : ""}${escapeHtml(String(measurement.delta))} grados vs previa)`
                                  : ""
                              }
                              ${measurement.notes ? ` - ${escapeHtml(measurement.notes)}` : ""}
                            </li>`,
                        )
                        .join("")}
                    </ul>
                  `
                  : ""
              }
            </section>
          `
          })
          .join("")
    const renderedMeasurementSummary = measurementRows.length === 0
      ? "<p>No hay mediciones articulares registradas.</p>"
      : `
          <table>
            <thead>
              <tr>
                <th>Sesion</th>
                <th>Fecha</th>
                <th>Articulacion</th>
                <th>Movimiento</th>
                <th>Lado</th>
                <th>Valor</th>
                <th>Diferencia</th>
                <th>Observacion</th>
              </tr>
            </thead>
            <tbody>
              ${measurementRows
                .map(
                  (measurement) => `
                    <tr>
                      <td>${escapeHtml(measurement.sessionLabel)}</td>
                      <td>${escapeHtml(formatSafeDate(measurement.sessionDate))}</td>
                      <td>${escapeHtml(measurement.joint)}</td>
                      <td>${escapeHtml(measurement.movement)}</td>
                      <td>${escapeHtml(measurement.side)}</td>
                      <td>${escapeHtml(String(measurement.valueDegrees))} grados</td>
                      <td>${typeof measurement.delta === "number" ? `${measurement.delta > 0 ? "+" : ""}${escapeHtml(String(measurement.delta))} grados` : "-"}</td>
                      <td>${measurement.notes ? escapeHtml(measurement.notes) : "-"}</td>
                    </tr>`,
                )
                .join("")}
            </tbody>
          </table>
        `

    const html = `
      <!doctype html>
      <html lang="es">
        <head>
          <meta charset="utf-8" />
          <title>Historial clinico - ${escapeHtml(patientName)}</title>
          <style>
            body { font-family: Arial, sans-serif; padding: 24px; color: #111827; }
            h1 { margin: 0 0 8px; font-size: 22px; }
            h2 { margin: 24px 0 8px; font-size: 18px; border-bottom: 1px solid #e5e7eb; padding-bottom: 6px; }
            h3 { margin: 0 0 10px; font-size: 16px; }
            p { margin: 6px 0; line-height: 1.4; font-size: 13px; }
            .meta { color: #4b5563; font-size: 12px; margin-bottom: 14px; }
            .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 8px 18px; }
            .session { border: 1px solid #e5e7eb; border-radius: 8px; padding: 12px; margin-bottom: 12px; page-break-inside: avoid; }
            table { width: 100%; border-collapse: collapse; margin-top: 10px; }
            th, td { border: 1px solid #e5e7eb; padding: 6px 8px; text-align: left; font-size: 12px; }
            th { background: #f9fafb; }
            @media print { body { padding: 8mm; } }
          </style>
        </head>
        <body>
          <h1>Historial Clinico del Paciente</h1>
          <div class="meta">Generado el ${escapeHtml(format(new Date(), "dd/MM/yyyy HH:mm"))}</div>

          <h2>Datos Generales</h2>
          <div class="grid">
            <p><strong>Nombre:</strong> ${escapeHtml(patientName)}</p>
            <p><strong>Cédula:</strong> ${escapeHtml(patient.cedula)}</p>
            <p><strong>Edad:</strong> ${escapeHtml(String(age))} años</p>
            <p><strong>Genero:</strong> ${renderText(patient.gender)}</p>
            <p><strong>Telefono:</strong> ${renderText(patient.phone)}</p>
            <p><strong>Email:</strong> ${renderText(patient.email, "No registrado")}</p>
            <p><strong>Direccion:</strong> ${renderText(patient.address, "No registrada")}</p>
            <p><strong>Paciente desde:</strong> ${escapeHtml(formatSafeDate(patient.createdAt))}</p>
            <p><strong>Diagnostico:</strong> ${renderText(patient.diagnosis, "Sin diagnostico registrado")}</p>
            <p><strong>Alergias:</strong> ${renderText(patient.allergies, "Ninguna conocida")}</p>
            <p><strong>Contraindicaciones:</strong> ${renderText(patient.contraindications, "No tiene.")}</p>
            <p><strong>Medicacion actual:</strong> ${renderText(patient.currentMedications, "Ninguna")}</p>
          </div>

          <h2>Historial de Sesiones</h2>
          ${renderedSessions}

          <h2>Resumen de Rangos Articulares</h2>
          ${renderedMeasurementSummary}
        </body>
      </html>
    `

    openPrintHtml(html)
  }

  return (
    <div className="flex flex-col gap-6">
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
              Cédula: {patient.cedula} | {age} años | {patient.gender}
            </p>
          </div>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => setActiveTab("datos")}>
            Editar datos
          </Button>
          <Button variant="outline" onClick={() => setReportDialogOpen(true)}>
            <FilePlus2 className="mr-2 h-4 w-4" />
            Emitir informe
          </Button>
          <Button variant="outline" onClick={handleExportClinicalHistory}>
            <FileDown className="mr-2 h-4 w-4" />
            {isDentalClinic ? "Exportar ficha clínica" : "Exportar Historial Clinico"}
          </Button>
        </div>
      </div>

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

      <Card>
        <CardContent className="p-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-1">
                {isDentalClinic ? "Diagnostico / motivo clínico" : "Diagnostico"}
              </p>
              <p className="text-sm">{patient.diagnosis || "Sin diagnostico registrado"}</p>
            </div>
            <div>
              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-1">
                {isDentalClinic ? "Derivado por / referencia" : "Derivado por"}
              </p>
              <p className="text-sm">{patient.referredBy || "No especificado"}</p>
            </div>
            <div>
              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-1">Alergias</p>
              <p className="text-sm">{patient.allergies || "Ninguna conocida"}</p>
            </div>
            <div>
              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-1">Contraindicaciones</p>
              <p className="text-sm">{patient.contraindications || "No tiene."}</p>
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

      <Tabs
        value={activeTab}
        onValueChange={(value) => {
          if (value === "historia" || value === "sesiones" || value === "pagos" || value === "informes" || value === "datos" || value === "odontologia") {
            setActiveTab(value)
          }
        }}
      >
        <TabsList>
          <TabsTrigger value="historia">{isDentalClinic ? "Resumen clinico" : "Historia clinica"}</TabsTrigger>
          {isDentalClinic ? <TabsTrigger value="odontologia">Odontologia</TabsTrigger> : null}
          {!isDentalClinic ? <TabsTrigger value="sesiones">Sesiones ({sessions.length})</TabsTrigger> : null}
          <TabsTrigger value="pagos">Pagos ({payments.length})</TabsTrigger>
          <TabsTrigger value="informes">Informes ({reports.length})</TabsTrigger>
          <TabsTrigger value="datos">Editar datos</TabsTrigger>
        </TabsList>

        <TabsContent value="historia" className="mt-4">
          {isDentalClinic ? (
            <div className="space-y-4">
              <Card>
                <CardContent className="p-4">
                  <p className="text-sm text-muted-foreground">
                    Estás viendo la experiencia de {specialty.label.toLowerCase()}. El historial de sesiones de fisioterapia queda reemplazado por una ficha clínica dental básica y un resumen de odontograma.
                  </p>
                </CardContent>
              </Card>
              <DentalRecordSummary patient={patient} />
            </div>
          ) : (
            <ClinicalHistory patientId={patient.id} />
          )}
        </TabsContent>

        {isDentalClinic ? (
          <TabsContent value="odontologia" className="mt-4">
            <div className="space-y-4">
              <DentalTreatmentPlanner patient={patient} />
              <DentalOdontogramEditor patient={patient} />
              <DentalRecordSummary patient={patient} />
            </div>
          </TabsContent>
        ) : null}

        {!isDentalClinic ? (
        <TabsContent value="sesiones" className="mt-4">
          <div className="flex flex-col gap-3">
            {sessions.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">No hay sesiones registradas</p>
            ) : (
              sessions.map((session) => {
                const attachments = Array.isArray(session.attachments) ? session.attachments : []
                const category = getSessionCategory(session, exerciseCategories)
                const subcategory = getSessionSubcategory(session, exerciseSubcategories)
                return (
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
                        <Button size="sm" variant="outline" onClick={() => setSelectedSession(session)}>
                          <Eye className="mr-1.5 h-3.5 w-3.5" />
                          Ver detalles de la sesion
                        </Button>
                      </div>

                      {session.objectives && (
                        <div className="mt-3">
                          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Objetivos</p>
                          <p className="text-sm text-foreground">{session.objectives}</p>
                        </div>
                      )}
                      {(category || subcategory) && (
                        <div className="mt-2">
                          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Categoria clinica</p>
                          <div className="mt-1 flex flex-wrap gap-2">
                            {category && <Badge variant="secondary">{category.name}</Badge>}
                            {subcategory && <Badge variant="outline">{subcategory.name}</Badge>}
                          </div>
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

                      {attachments.length > 0 && (
                        <div className="mt-3 flex flex-wrap gap-2">
                          {attachments.map((att) => (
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
                )
              })
            )}
          </div>
        </TabsContent>
        ) : null}

        <TabsContent value="pagos" className="mt-4">
          <div className="flex flex-col gap-3">
            {payments.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">No hay pagos registrados</p>
            ) : (
              payments.map((payment) => (
                <Card key={payment.id}>
                  <CardContent className="flex items-center justify-between p-4">
                    <div>
                      <p className="text-sm font-medium">
                        {isPackagePayment(payment)
                          ? payment.description || `Cuponera de ${payment.packageSessionsTotal ?? 0} sesiones`
                          : payment.description || "Sin descripcion"}
                      </p>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        {format(parseISO(payment.date), "d MMM yyyy", { locale: es })} | {formatPaymentMethod(payment.method, payment.cardType, payment.cardBrand)}
                      </p>
                      {(payment.dentalTreatmentIds?.length ?? 0) > 0 && (
                        <p className="mt-1 text-xs font-medium text-primary">
                          Tratamientos dentales vinculados: {payment.dentalTreatmentIds?.length}
                        </p>
                      )}
                      {isPackagePayment(payment) && (
                        <p className="mt-1 text-xs text-primary">
                          Usadas: {getPackageUsage(payment).used}/{getPackageUsage(payment).total} | Disponibles: {getPackageUsage(payment).remaining}
                        </p>
                      )}
                      {Array.isArray(payment.attachments) && payment.attachments.length > 0 && (
                        <div className="mt-2 flex flex-wrap gap-2">
                          {payment.attachments.map((attachment) => (
                            <a
                              key={attachment.id}
                              href={attachment.url}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1.5 rounded-md bg-muted px-2.5 py-1.5 text-xs hover:underline"
                            >
                              <Paperclip className="h-3.5 w-3.5" />
                              {attachment.name}
                            </a>
                          ))}
                        </div>
                      )}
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

        <TabsContent value="informes" className="mt-4">
          <div className="flex flex-col gap-3">
            {reports.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">No hay informes emitidos</p>
            ) : (
              reports.map((report) => (
                <Card key={report.id}>
                  <CardContent className="p-4">
                    <div className="flex items-start justify-between gap-4">
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold">Informe del {formatSafeDate(report.date)}</p>
                        <p className="mt-1 text-sm text-foreground">{report.diagnosis || "Sin diagnostico adicional"}</p>
                        {report.additionalDetails && (
                          <p className="mt-2 text-sm text-muted-foreground">{report.additionalDetails}</p>
                        )}
                        {report.attachments.length > 0 && (
                          <div className="mt-3 flex flex-wrap gap-2">
                            {report.attachments.map((attachment) => (
                              <a
                                key={attachment.id}
                                href={attachment.url}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1.5 rounded-md bg-muted px-2.5 py-1.5 text-xs hover:underline"
                              >
                                <Paperclip className="h-3 w-3 text-muted-foreground" />
                                {attachment.name}
                              </a>
                            ))}
                          </div>
                        )}
                      </div>
                      <Button variant="outline" size="sm" onClick={() => openPrintHtml(buildPatientReportHtml(report))}>
                        <FileDown className="mr-1.5 h-3.5 w-3.5" />
                        Descargar PDF
                      </Button>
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

      <Dialog open={!!selectedSession} onOpenChange={(open) => !open && setSelectedSession(null)}>
        <DialogContent className="sm:max-w-2xl max-h-[85vh] overflow-y-auto">
          {selectedSession && (
            <>
              <DialogHeader>
                <DialogTitle>
                  {formatSafeDate(selectedSession.date)} - {selectedSession.type}
                </DialogTitle>
              </DialogHeader>
              <div className="flex flex-col gap-4">
                <p className="text-sm text-muted-foreground">
                  {selectedSession.duration} minutos
                  {selectedSession.templateUsed ? ` | Plantilla: ${selectedSession.templateUsed}` : ""}
                </p>

                {(() => {
                  const category = getSessionCategory(selectedSession, exerciseCategories)
                  const subcategory = getSessionSubcategory(selectedSession, exerciseSubcategories)
                  return category || subcategory ? (
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Categoria clinica</p>
                      <div className="mt-1 flex flex-wrap gap-2">
                        {category && <Badge variant="secondary">{category.name}</Badge>}
                        {subcategory && <Badge variant="outline">{subcategory.name}</Badge>}
                      </div>
                    </div>
                  ) : null
                })()}

                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Objetivos</p>
                  <p className="text-sm text-foreground">{selectedSession.objectives || "Sin objetivos registrados"}</p>
                </div>

                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Tecnicas</p>
                  <p className="text-sm text-foreground">{selectedSession.techniques || "Sin tecnicas registradas"}</p>
                </div>

                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Evolucion</p>
                  <p className="text-sm text-foreground">{selectedSession.evolution || "Sin evolucion registrada"}</p>
                </div>

                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Notas</p>
                  <p className="text-sm text-muted-foreground">{selectedSession.notes || "Sin notas"}</p>
                </div>

                {(() => {
                  const sessionMeasurements = getSessionMeasurements(selectedSession)
                  return sessionMeasurements.length > 0 ? (
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Rangos articulares</p>
                      <div className="mt-2 space-y-2">
                        {sessionMeasurements.map((measurement) => (
                          <div key={measurement.id} className="rounded-md border bg-muted/20 px-3 py-2">
                            <p className="text-sm font-medium">
                              {formatMeasurementLabel(measurement)}: {measurement.valueDegrees} grados
                            </p>
                            {typeof measurement.delta === "number" && (
                              <p className={`text-xs ${measurement.delta > 0 ? "text-emerald-600" : measurement.delta < 0 ? "text-amber-600" : "text-muted-foreground"}`}>
                                {measurement.delta > 0 ? "+" : ""}
                                {measurement.delta} grados vs sesion previa
                              </p>
                            )}
                            {measurement.notes && <p className="text-xs text-muted-foreground">{measurement.notes}</p>}
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : null
                })()}

                {Array.isArray(selectedSession.attachments) && selectedSession.attachments.length > 0 && (
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Documentos de la sesion</p>
                    <div className="mt-2 flex flex-col gap-2">
                      {selectedSession.attachments.map((att) => (
                        <a
                          key={att.id}
                          href={att.url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex w-fit items-center gap-1.5 rounded-md bg-muted px-2.5 py-1.5 text-xs hover:underline"
                        >
                          <Paperclip className="h-3 w-3 text-muted-foreground" />
                          {att.name}
                        </a>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>

      <PatientReportDialog
        open={reportDialogOpen}
        onOpenChange={setReportDialogOpen}
        initialDiagnosis={patient.diagnosis}
        onSubmit={handleCreatePatientReport}
      />
    </div>
  )
}

