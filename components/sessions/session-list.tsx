"use client"

import { Trash2, ClipboardList } from "lucide-react"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { EmptyState } from "@/components/shared/empty-state"
import { useClinic } from "@/lib/store"
import { format, parseISO } from "date-fns"
import { es } from "date-fns/locale"
import type { Session } from "@/lib/types"

interface SessionListProps {
  sessions: Session[]
  onDelete: (id: string) => void
  onOpen: (session: Session) => void
}

export function SessionList({ sessions, onDelete, onOpen }: SessionListProps) {
  const { patients, payments } = useClinic()

  const getPatientName = (patientId: string) => {
    const patient = patients.find((p) => p.id === patientId)
    return patient ? `${patient.firstName} ${patient.lastName}` : "Paciente"
  }

  const paidSessionIds = new Set(
    payments
      .filter((payment) => payment.status === "pagado" && payment.sessionId)
      .map((payment) => payment.sessionId as string),
  )

  if (sessions.length === 0) {
    return (
      <EmptyState
        icon={ClipboardList}
        title="Sin sesiones registradas"
        description="Registra una nueva sesion para comenzar."
      />
    )
  }

  return (
    <div className="rounded-lg border">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Fecha</TableHead>
            <TableHead>Paciente</TableHead>
            <TableHead className="hidden md:table-cell">Tipo</TableHead>
            <TableHead className="hidden md:table-cell">Cobro</TableHead>
            <TableHead className="hidden sm:table-cell">Duracion</TableHead>
            <TableHead className="hidden lg:table-cell">Notas</TableHead>
            <TableHead className="w-24 text-right">
              <span className="sr-only">Acciones</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {sessions.map((session) => {
            const isPaid = paidSessionIds.has(session.id)

            return (
            <TableRow
              key={session.id}
              className={`cursor-pointer border-l-[6px] ${
                isPaid
                  ? "border-l-emerald-700 bg-emerald-100/80 hover:bg-emerald-100"
                  : "border-l-sky-700 bg-sky-100/80 hover:bg-sky-100"
              }`}
              onClick={() => onOpen(session)}
            >
              <TableCell className="text-sm">
                {format(parseISO(session.date), "d MMM yyyy", { locale: es })}
              </TableCell>
              <TableCell className="font-medium">{getPatientName(session.patientId)}</TableCell>
              <TableCell className="hidden md:table-cell">
                <Badge variant="outline" className="text-xs">{session.type}</Badge>
              </TableCell>
              <TableCell className="hidden md:table-cell">
                <Badge
                  className={
                    isPaid
                      ? "border border-emerald-700 bg-emerald-700 text-white"
                      : "border border-sky-700 bg-sky-700 text-white"
                  }
                >
                  {isPaid ? "Pagada" : "Sin pago"}
                </Badge>
              </TableCell>
              <TableCell className="hidden sm:table-cell text-muted-foreground">{session.duration} min</TableCell>
              <TableCell className="hidden lg:table-cell text-muted-foreground max-w-[200px] truncate">
                {session.notes}
              </TableCell>
              <TableCell className="text-right">
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8 text-muted-foreground hover:text-destructive"
                  onClick={(event) => {
                    event.stopPropagation()
                    onDelete(session.id)
                  }}
                >
                  <Trash2 className="h-4 w-4" />
                  <span className="sr-only">Eliminar sesion</span>
                </Button>
              </TableCell>
            </TableRow>
          )})}
        </TableBody>
      </Table>
    </div>
  )
}
