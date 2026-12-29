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
import { Button } from "@/components/shared/async-button"
import { Badge } from "@/components/ui/badge"
import { EmptyState } from "@/components/shared/empty-state"
import { useClinic } from "@/lib/store"
import { getSessionPaymentCoverage } from "@/lib/payment-packages"
import { format, parseISO } from "date-fns"
import { es } from "date-fns/locale"
import type { Session } from "@/lib/types"
import { getSessionCategory, getSessionSubcategory } from "@/lib/session-taxonomy"

interface SessionListProps {
  sessions: Session[]
  onDelete: (id: string) => void | Promise<void>
  onOpen: (session: Session) => void
}

export function SessionList({ sessions, onDelete, onOpen }: SessionListProps) {
  const { patients, payments, branches, exerciseCategories, exerciseSubcategories } = useClinic()

  const getPatientName = (patientId: string) => {
    const patient = patients.find((p) => p.id === patientId)
    return patient ? `${patient.firstName} ${patient.lastName}` : "Paciente"
  }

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
            const coverage = getSessionPaymentCoverage(payments, session.id)
            const isPaid = Boolean(coverage)
            const category = getSessionCategory(session, exerciseCategories)
            const subcategory = getSessionSubcategory(session, exerciseSubcategories)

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
                <div className="flex flex-col gap-1">
                  <Badge variant="outline" className="text-xs w-fit">{session.type}</Badge>
                  {session.professionalName ? (
                    <span className="text-xs text-muted-foreground">
                      Profesional: {session.professionalName}
                    </span>
                  ) : null}
                  {category || subcategory ? (
                    <span className="text-xs text-muted-foreground">
                      {[category?.name, subcategory?.name].filter(Boolean).join(" / ")}
                    </span>
                  ) : null}
                  {session.branchId ? (
                    <span className="text-xs text-muted-foreground">
                      {branches.find((branch) => branch.id === session.branchId)?.name ?? "Sin sucursal"}
                    </span>
                  ) : null}
                </div>
              </TableCell>
              <TableCell className="hidden md:table-cell">
                <Badge
                  className={
                    isPaid
                      ? "border border-emerald-700 bg-emerald-700 text-white"
                      : "border border-sky-700 bg-sky-700 text-white"
                  }
                >
                  {coverage?.type === "cuponera" ? "Cuponera" : isPaid ? "Pagada" : "Sin pago"}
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
                  onClick={async (event) => {
                    event.stopPropagation()
                    await onDelete(session.id)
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
