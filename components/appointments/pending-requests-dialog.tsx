"use client"

import Image from "next/image"

import type { Appointment, Branch, Patient } from "@/lib/types"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/shared/async-button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"

type PendingRequestsDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  appointments: Appointment[]
  patients: Patient[]
  branches: Branch[]
  onApprove: (appointment: Appointment) => void
  onReject: (appointment: Appointment) => void
  onEdit: (appointment: Appointment) => void
}

function getAppointmentDisplayName(appointment: Appointment, patients: Patient[]) {
  if (appointment.patientId) {
    const patient = patients.find((item) => item.id === appointment.patientId)
    if (patient) {
      return `${patient.firstName} ${patient.lastName}`
    }
  }

  return [appointment.requesterFirstName, appointment.requesterLastName].filter(Boolean).join(" ").trim() || "Solicitud pendiente"
}

export function PendingRequestsDialog({
  open,
  onOpenChange,
  appointments,
  patients,
  branches,
  onApprove,
  onReject,
  onEdit,
}: PendingRequestsDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>Solicitudes pendientes de aprobación</DialogTitle>
          <DialogDescription>
            Revisa el comprobante, aprueba o rechaza la reserva y asigna el paciente si lo necesitas.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          {appointments.length === 0 ? (
            <div className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">
              No hay solicitudes pendientes en este momento.
            </div>
          ) : null}

          {appointments.map((appointment) => {
            const branchName = branches.find((branch) => branch.id === appointment.branchId)?.name

            return (
              <div key={appointment.id} className="rounded-xl border p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-medium">{getAppointmentDisplayName(appointment, patients)}</p>
                      <Badge variant="secondary">Pendiente</Badge>
                      {branchName ? <Badge variant="outline">{branchName}</Badge> : null}
                    </div>
                    <p className="text-sm text-muted-foreground">
                      {appointment.date} · {appointment.startTime} - {appointment.endTime}
                    </p>
                    {appointment.requesterPhone ? (
                      <p className="text-sm text-muted-foreground">Celular: {appointment.requesterPhone}</p>
                    ) : null}
                    {appointment.notes ? <p className="text-sm">{appointment.notes}</p> : null}
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <Button size="sm" variant="outline" onClick={() => onEdit(appointment)}>
                      Editar
                    </Button>
                    <Button size="sm" variant="destructive" onClick={() => onReject(appointment)}>
                      Rechazar
                    </Button>
                    <Button size="sm" onClick={() => onApprove(appointment)}>
                      Aprobar
                    </Button>
                  </div>
                </div>

                <div className="mt-4 grid gap-4 md:grid-cols-[0.9fr_1.1fr]">
                  <div className="space-y-1 text-sm">
                    <p className="font-medium">Datos de la reserva</p>
                    <p className="text-muted-foreground">Seña declarada: ${appointment.reservationDepositAmount ?? 0}</p>
                    <p className="text-muted-foreground">
                      {appointment.reservationAcceptedTerms ? "Aceptó condiciones de reserva" : "Sin aceptación registrada"}
                    </p>
                    {appointment.patientId ? (
                      <p className="text-muted-foreground">Paciente ya asignado en sistema</p>
                    ) : (
                      <p className="text-muted-foreground">Aún sin paciente asignado en el sistema</p>
                    )}
                  </div>

                  <div className="space-y-2">
                    <p className="text-sm font-medium">Comprobante</p>
                    {appointment.reservationReceipt ? (
                      <div className="rounded-lg border bg-muted/20 p-3">
                        <a
                          href={appointment.reservationReceipt.url}
                          target="_blank"
                          rel="noreferrer"
                          className="text-sm font-medium text-primary underline-offset-4 hover:underline"
                        >
                          Ver archivo adjunto
                        </a>
                        {appointment.reservationReceipt.type === "image" ? (
                          <Image unoptimized width={480} height={320}
                            src={appointment.reservationReceipt.url}
                            alt={appointment.reservationReceipt.name}
                            className="mt-3 max-h-56 rounded-md border object-contain"
                          />
                        ) : null}
                      </div>
                    ) : (
                      <div className="rounded-lg border border-dashed p-3 text-sm text-muted-foreground">
                        No hay comprobante cargado.
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      </DialogContent>
    </Dialog>
  )
}
