"use client"

import Link from "next/link"
import { MoreHorizontal, Eye, Pencil, Trash2 } from "lucide-react"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { Button } from "@/components/shared/async-button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { StatusBadge } from "@/components/shared/status-badge"
import { EmptyState } from "@/components/shared/empty-state"
import { Users } from "lucide-react"
import type { Patient } from "@/lib/types"

interface PatientTableProps {
  patients: Patient[]
  onDelete?: (id: string) => void | Promise<void>
}

export function PatientTable({ patients, onDelete }: PatientTableProps) {
  if (patients.length === 0) {
    return (
      <EmptyState
        icon={Users}
        title="No se encontraron pacientes"
        description="Agrega un nuevo paciente o ajusta los filtros de busqueda."
      />
    )
  }

  return (
    <div className="rounded-lg border">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Cédula</TableHead>
            <TableHead>Nombre</TableHead>
            <TableHead className="hidden md:table-cell">Telefono</TableHead>
            <TableHead className="hidden lg:table-cell">Contraindicaciones</TableHead>
            <TableHead className="hidden lg:table-cell">Diagnostico</TableHead>
            <TableHead>Estado</TableHead>
            <TableHead className="w-10">
              <span className="sr-only">Acciones</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {patients.map((patient) => (
            <TableRow key={patient.id} className="cursor-pointer">
              <TableCell className="font-mono text-sm">{patient.cedula}</TableCell>
              <TableCell>
                <Link
                  href={`/pacientes/${patient.id}`}
                  className="font-medium text-foreground hover:text-primary"
                >
                  {patient.firstName} {patient.lastName}
                </Link>
              </TableCell>
              <TableCell className="hidden md:table-cell text-muted-foreground">{patient.phone}</TableCell>
              <TableCell className="hidden lg:table-cell text-muted-foreground max-w-[220px] truncate">
                {patient.contraindications || "No tiene."}
              </TableCell>
              <TableCell className="hidden lg:table-cell text-muted-foreground max-w-[200px] truncate">
                {patient.diagnosis}
              </TableCell>
              <TableCell>
                <StatusBadge status={patient.status} />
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
                    <DropdownMenuItem asChild>
                      <Link href={`/pacientes/${patient.id}`}>
                        <Eye className="mr-2 h-4 w-4" />
                        Ver ficha
                      </Link>
                    </DropdownMenuItem>
                    <DropdownMenuItem asChild>
                      <Link href={`/pacientes/${patient.id}?tab=datos`}>
                        <Pencil className="mr-2 h-4 w-4" />
                        Editar
                      </Link>
                    </DropdownMenuItem>
                    {onDelete && (
                      <DropdownMenuItem
                        className="text-destructive"
                        onClick={async () => await onDelete(patient.id)}
                      >
                        <Trash2 className="mr-2 h-4 w-4" />
                        Eliminar
                      </DropdownMenuItem>
                    )}
                  </DropdownMenuContent>
                </DropdownMenu>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  )
}
