"use client"

import { ClipboardList, Eye, Trash2 } from "lucide-react"
import { format, parseISO } from "date-fns"
import { es } from "date-fns/locale"
import { EmptyState } from "@/components/shared/empty-state"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/shared/async-button"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { useClinic } from "@/lib/store"
import type { DentalConsultation } from "@/lib/types"

interface DentalConsultationListProps {
  consultations: DentalConsultation[]
  onOpen: (consultation: DentalConsultation) => void
  onDelete: (id: string) => void | Promise<void>
}

export function DentalConsultationList({ consultations, onOpen, onDelete }: DentalConsultationListProps) {
  const { patients, branches } = useClinic()

  const getPatientName = (patientId: string) => {
    const patient = patients.find((item) => item.id === patientId)
    return patient ? `${patient.firstName} ${patient.lastName}` : "Paciente"
  }

  if (consultations.length === 0) {
    return (
      <EmptyState
        icon={ClipboardList}
        title="Sin consultas registradas"
        description="Registra la primera consulta odontológica para empezar el historial clínico."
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
            <TableHead className="hidden lg:table-cell">Resumen</TableHead>
            <TableHead className="w-32 text-right">
              <span className="sr-only">Acciones</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {consultations.map((consultation) => (
            <TableRow
              key={consultation.id}
              className="cursor-pointer border-l-[6px] border-l-primary/80 bg-primary/5 hover:bg-primary/10"
              onClick={() => onOpen(consultation)}
            >
              <TableCell className="text-sm">
                {format(parseISO(consultation.date), "d MMM yyyy", { locale: es })}
              </TableCell>
              <TableCell className="font-medium">
                <div className="flex flex-col gap-1">
                  <span>{getPatientName(consultation.patientId)}</span>
                  {consultation.branchId ? (
                    <span className="text-xs text-muted-foreground">
                      {branches.find((branch) => branch.id === consultation.branchId)?.name ?? "Sin sucursal"}
                    </span>
                  ) : null}
                </div>
              </TableCell>
              <TableCell className="hidden md:table-cell">
                <div className="flex flex-col gap-1">
                  <Badge variant="outline" className="w-fit text-xs">{consultation.type}</Badge>
                  {consultation.professionalName ? (
                    <span className="text-xs text-muted-foreground">{consultation.professionalName}</span>
                  ) : null}
                </div>
              </TableCell>
              <TableCell className="hidden lg:table-cell max-w-[260px] text-muted-foreground">
                <p className="truncate">{consultation.procedures || consultation.findings || consultation.chiefComplaint || "Sin detalle cargado"}</p>
              </TableCell>
              <TableCell className="text-right">
                <div className="flex justify-end gap-1">
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8 text-muted-foreground"
                    onClick={(event) => {
                      event.stopPropagation()
                      onOpen(consultation)
                    }}
                  >
                    <Eye className="h-4 w-4" />
                    <span className="sr-only">Ver o editar consulta</span>
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8 text-muted-foreground hover:text-destructive"
                    onClick={async (event) => {
                      event.stopPropagation()
                      await onDelete(consultation.id)
                    }}
                  >
                    <Trash2 className="h-4 w-4" />
                    <span className="sr-only">Eliminar consulta</span>
                  </Button>
                </div>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  )
}
