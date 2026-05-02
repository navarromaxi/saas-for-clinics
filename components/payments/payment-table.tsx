"use client"

import { format } from "date-fns"
import { es } from "date-fns/locale"
import { MoreHorizontal, Trash2, Eye, Paperclip, Pencil } from "lucide-react"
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
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { StatusBadge } from "@/components/shared/status-badge"
import { EmptyState } from "@/components/shared/empty-state"
import { useClinic } from "@/lib/store"
import { getPackageDisplayName, getPackageUsage, isPackagePayment } from "@/lib/payment-packages"
import type { Payment } from "@/lib/types"
import { CreditCard } from "lucide-react"

const methodLabels: Record<string, string> = {
  efectivo: "Efectivo",
  tarjeta: "Tarjeta",
  transferencia: "Transferencia",
  seguro: "Seguro",
}

const cardTypeLabels: Record<string, string> = {
  credito: "Crédito",
  debito: "Débito",
  otra: "Otra",
}

interface PaymentTableProps {
  payments: Payment[]
  onDelete: (id: string) => void
  onEdit: (payment: Payment) => void
  onViewPatient?: (patientId: string) => void
}

export function PaymentTable({ payments, onDelete, onEdit, onViewPatient }: PaymentTableProps) {
  const { patients, branches } = useClinic()

  if (payments.length === 0) {
    return (
      <EmptyState
        icon={CreditCard}
        title="Sin pagos registrados"
        description="No se encontraron pagos con los filtros aplicados."
      />
    )
  }

  return (
    <div className="rounded-lg border bg-card">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Fecha</TableHead>
            <TableHead>Paciente</TableHead>
            <TableHead>Descripcion</TableHead>
            <TableHead className="text-right">Monto</TableHead>
            <TableHead>Metodo</TableHead>
            <TableHead>Estado</TableHead>
            <TableHead className="w-10">
              <span className="sr-only">Acciones</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {payments.map((payment) => {
            const patient = patients.find((p) => p.id === payment.patientId)
            const packageUsage = getPackageUsage(payment)
            return (
              <TableRow key={payment.id}>
                <TableCell className="font-medium">
                  {format(new Date(payment.date + "T12:00:00"), "dd MMM yyyy", { locale: es })}
                </TableCell>
                <TableCell>
                  {patient ? (
                    <button
                      onClick={() => onViewPatient?.(patient.id)}
                      className="text-primary hover:underline font-medium"
                    >
                      {patient.firstName} {patient.lastName}
                    </button>
                  ) : (
                    <span className="text-muted-foreground">Paciente no encontrado</span>
                  )}
                </TableCell>
                <TableCell className="max-w-[200px] truncate text-muted-foreground">
                  {isPackagePayment(payment)
                    ? getPackageDisplayName(payment)
                    : payment.description || "Sin descripcion"}
                  {(payment.dentalTreatmentIds?.length ?? 0) > 0 && (
                    <p className="mt-1 text-xs font-medium text-primary">
                      Tratamientos dentales vinculados: {payment.dentalTreatmentIds?.length}
                    </p>
                  )}
                  {payment.branchId ? (
                    <p className="mt-1 text-xs text-muted-foreground">
                      Sucursal: {branches.find((branch) => branch.id === payment.branchId)?.name ?? "Sin sucursal"}
                    </p>
                  ) : null}
                  {isPackagePayment(payment) && (
                    <p className="mt-1 text-xs text-muted-foreground">
                      Usadas: {packageUsage.used}/{packageUsage.total} | Disponibles: {packageUsage.remaining}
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
                          className="inline-flex items-center gap-1 rounded-md bg-muted px-2 py-1 text-xs hover:underline"
                        >
                          <Paperclip className="h-3.5 w-3.5" />
                          {attachment.name}
                        </a>
                      ))}
                    </div>
                  )}
                </TableCell>
                <TableCell className="text-right font-semibold tabular-nums">
                  ${payment.amount.toLocaleString("es-AR")}
                </TableCell>
                <TableCell>
                  {isPackagePayment(payment) && (
                    <p className="mb-1 text-xs font-medium text-primary">Cuponera</p>
                  )}
                  {payment.method === "tarjeta" && payment.cardType
                    ? `Tarjeta de ${cardTypeLabels[payment.cardType] || payment.cardType}`
                    : (methodLabels[payment.method] || payment.method)}
                  {payment.method === "tarjeta" && payment.cardBrand ? ` - ${payment.cardBrand}` : ""}
                </TableCell>
                <TableCell>
                  <StatusBadge status={payment.status} />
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
                      {patient && (
                        <DropdownMenuItem onClick={() => onViewPatient?.(patient.id)}>
                          <Eye className="mr-2 h-4 w-4" />
                          Ver paciente
                        </DropdownMenuItem>
                      )}
                      <DropdownMenuItem onClick={() => onEdit(payment)}>
                        <Pencil className="mr-2 h-4 w-4" />
                        Editar
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        className="text-destructive"
                        onClick={() => onDelete(payment.id)}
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
