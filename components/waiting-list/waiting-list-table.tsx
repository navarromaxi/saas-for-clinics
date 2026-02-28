"use client"

import { format } from "date-fns"
import { es } from "date-fns/locale"
import { MoreHorizontal, Trash2, Phone, CalendarPlus } from "lucide-react"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Badge } from "@/components/ui/badge"
import { StatusBadge } from "@/components/shared/status-badge"
import { EmptyState } from "@/components/shared/empty-state"
import { useClinic } from "@/lib/store"
import type { WaitingListEntry } from "@/lib/types"
import { Clock } from "lucide-react"

interface WaitingListTableProps {
  entries: WaitingListEntry[]
  onDelete: (id: string) => void
  onContact: (id: string) => void
  onAssign: (id: string) => void
}

export function WaitingListTable({ entries, onDelete, onContact, onAssign }: WaitingListTableProps) {
  const { patients } = useClinic()

  if (entries.length === 0) {
    return (
      <EmptyState
        icon={Clock}
        title="Lista de espera vacia"
        description="No hay pacientes en la lista de espera actualmente."
      />
    )
  }

  return (
    <div className="rounded-lg border bg-card">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Paciente</TableHead>
            <TableHead>Motivo</TableHead>
            <TableHead>Prioridad</TableHead>
            <TableHead>Dias preferidos</TableHead>
            <TableHead>Horario preferido</TableHead>
            <TableHead>Agregado</TableHead>
            <TableHead>Estado</TableHead>
            <TableHead className="w-10">
              <span className="sr-only">Acciones</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {entries.map((entry) => {
            const patient = patients.find((p) => p.id === entry.patientId)
            const displayName = patient ? `${patient.firstName} ${patient.lastName}` : entry.contactName || "Sin nombre"
            const displayPhone = patient?.phone || entry.contactPhone || "-"
            return (
              <TableRow key={entry.id}>
                <TableCell className="font-medium">
                  <div className="flex flex-col">
                    <span>{displayName}</span>
                    <span className="text-xs text-muted-foreground">{displayPhone}</span>
                  </div>
                </TableCell>
                <TableCell className="max-w-[200px] text-muted-foreground">
                  {entry.reason}
                </TableCell>
                <TableCell>
                  <StatusBadge status={entry.priority} type="priority" />
                </TableCell>
                <TableCell>
                  <div className="flex flex-wrap gap-1">
                    {entry.preferredDays.map((day) => (
                      <Badge key={day} variant="outline" className="text-xs capitalize">
                        {day}
                      </Badge>
                    ))}
                  </div>
                </TableCell>
                <TableCell className="text-muted-foreground">{entry.preferredTime}</TableCell>
                <TableCell className="text-muted-foreground">
                  {format(new Date(entry.addedAt + "T12:00:00"), "dd MMM", { locale: es })}
                </TableCell>
                <TableCell>
                  <StatusBadge status={entry.status} />
                </TableCell>
                <TableCell>
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="ghost" size="icon" className="h-8 w-8">
                        <MoreHorizontal className="h-4 w-4" />
                        <span className="sr-only">Acciones</span>
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem onClick={() => onContact(entry.id)}>
                        <Phone className="mr-2 h-4 w-4" />
                        Marcar contactado
                      </DropdownMenuItem>
                      <DropdownMenuItem onClick={() => onAssign(entry.id)}>
                        <CalendarPlus className="mr-2 h-4 w-4" />
                        Asignar turno
                      </DropdownMenuItem>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem
                        className="text-destructive"
                        onClick={() => onDelete(entry.id)}
                      >
                        <Trash2 className="mr-2 h-4 w-4" />
                        Eliminar
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </TableCell>
              </TableRow>
            )
          })}
        </TableBody>
      </Table>
    </div>
  )
}
