"use client"

import { format } from "date-fns"
import { es } from "date-fns/locale"
import { jsPDF } from "jspdf"
import { CreditCard, Eye, MoreHorizontal, Paperclip, Pencil, ReceiptText, Trash2 } from "lucide-react"
import { EmptyState } from "@/components/shared/empty-state"
import { StatusBadge } from "@/components/shared/status-badge"
import { Button } from "@/components/shared/async-button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { getPackageDisplayName, getPackageUsage, isPackagePayment } from "@/lib/payment-packages"
import { useClinic } from "@/lib/store"
import type { Payment } from "@/lib/types"

const methodLabels: Record<string, string> = {
  efectivo: "Efectivo",
  tarjeta: "Tarjeta",
  transferencia: "Transferencia",
  seguro: "Seguro",
}

const cardTypeLabels: Record<string, string> = {
  credito: "Credito",
  debito: "Debito",
  otra: "Otra",
}

interface PaymentTableProps {
  payments: Payment[]
  onDelete: (id: string) => void | Promise<void>
  onEdit: (payment: Payment) => void
  onViewPatient?: (patientId: string) => void
}

export function PaymentTable({ payments, onDelete, onEdit, onViewPatient }: PaymentTableProps) {
  const { clinic, patients, branches } = useClinic()

  const loadImageDataUrl = async (src: string) => {
    const response = await fetch(src)
    if (!response.ok) {
      throw new Error("No se pudo descargar el logo")
    }

    const blob = await response.blob()

    return await new Promise<string>((resolve, reject) => {
      const reader = new FileReader()
      reader.onloadend = () => {
        if (typeof reader.result === "string") {
          resolve(reader.result)
          return
        }
        reject(new Error("No se pudo leer el logo"))
      }
      reader.onerror = () => reject(new Error("No se pudo leer el logo"))
      reader.readAsDataURL(blob)
    })
  }

  const handleEmitReceipt = async (payment: Payment) => {
    if (payment.status !== "pagado") {
      return
    }

    const patient = patients.find((item) => item.id === payment.patientId)
    const branch = branches.find((item) => item.id === payment.branchId)
    const patientName = patient ? `${patient.firstName} ${patient.lastName}` : "Paciente no encontrado"
    const patientDocument = patient?.cedula || "No registrada"
    const paymentDateLabel = format(new Date(`${payment.date}T12:00:00`), "dd MMM yyyy", { locale: es })
    const paymentAmountLabel = payment.amount.toLocaleString("es-AR")
    const statusLabel =
      payment.status === "pagado" ? "Pagado" : payment.status === "pendiente" ? "Pendiente" : "Anulado"
    const methodLabel =
      payment.status !== "pagado"
        ? "Sin registrar"
        : payment.method === "tarjeta" && payment.cardType
          ? `Tarjeta de ${cardTypeLabels[payment.cardType] || payment.cardType}${payment.cardBrand ? ` - ${payment.cardBrand}` : ""}`
          : methodLabels[payment.method] || payment.method

    const pdf = new jsPDF({
      orientation: "portrait",
      unit: "mm",
      format: "a4",
    })

    const drawLabelValue = (label: string, value: string, x: number, y: number, width = 72) => {
      pdf.setFont("helvetica", "bold")
      pdf.setFontSize(10)
      pdf.setTextColor(100, 116, 139)
      pdf.text(label, x, y)

      pdf.setFont("helvetica", "normal")
      pdf.setFontSize(12)
      pdf.setTextColor(15, 23, 42)
      const lines = pdf.splitTextToSize(value, width)
      pdf.text(lines, x, y + 6)
      return y + 6 + lines.length * 5
    }

    pdf.setFillColor(248, 250, 252)
    pdf.roundedRect(12, 12, 186, 122, 6, 6, "F")
    pdf.setDrawColor(226, 232, 240)
    pdf.roundedRect(12, 12, 186, 122, 6, 6, "S")

    if (clinic.logo) {
      try {
        const imageDataUrl = await loadImageDataUrl(clinic.logo)
        pdf.addImage(imageDataUrl, "PNG", 20, 20, 22, 22)
      } catch {
        pdf.setFillColor(15, 118, 110)
        pdf.roundedRect(20, 20, 22, 22, 4, 4, "F")
        pdf.setFont("helvetica", "bold")
        pdf.setFontSize(16)
        pdf.setTextColor(255, 255, 255)
        pdf.text((clinic.name || "C").slice(0, 1).toUpperCase(), 31, 34, { align: "center" })
      }
    } else {
      pdf.setFillColor(15, 118, 110)
      pdf.roundedRect(20, 20, 22, 22, 4, 4, "F")
      pdf.setFont("helvetica", "bold")
      pdf.setFontSize(16)
      pdf.setTextColor(255, 255, 255)
      pdf.text((clinic.name || "C").slice(0, 1).toUpperCase(), 31, 34, { align: "center" })
    }

    pdf.setFont("helvetica", "bold")
    pdf.setFontSize(20)
    pdf.setTextColor(15, 23, 42)
    pdf.text(clinic.name || "Clinica", 48, 28)

    pdf.setFont("helvetica", "normal")
    pdf.setFontSize(10)
    pdf.setTextColor(71, 85, 105)
    pdf.text(clinic.address || "Direccion no registrada", 48, 35)
    pdf.text(`${clinic.phone || "Telefono no registrado"} | ${clinic.email || "Email no registrado"}`, 48, 41)

    pdf.setFont("helvetica", "bold")
    pdf.setFontSize(10)
    pdf.setTextColor(100, 116, 139)
    pdf.text("Fecha", 164, 24)
    pdf.setFont("helvetica", "normal")
    pdf.setFontSize(11)
    pdf.setTextColor(15, 23, 42)
    pdf.text(paymentDateLabel, 164, 31)
    pdf.setFillColor(236, 253, 245)
    pdf.setTextColor(22, 101, 52)
    pdf.roundedRect(160, 36, 28, 8, 4, 4, "F")
    pdf.setFont("helvetica", "bold")
    pdf.setFontSize(9)
    pdf.text(statusLabel, 174, 41.5, { align: "center" })

    pdf.setDrawColor(226, 232, 240)
    pdf.roundedRect(20, 58, 78, 34, 4, 4, "S")
    pdf.roundedRect(104, 58, 84, 34, 4, 4, "S")
    drawLabelValue("Paciente", patientName, 26, 67)
    drawLabelValue("Cedula", patientDocument, 26, 79)
    drawLabelValue("Telefono", patient?.phone || "No registrado", 110, 67)
    drawLabelValue("Sucursal", branch?.name || "Sin sucursal", 110, 79)

    pdf.setDrawColor(226, 232, 240)
    pdf.roundedRect(20, 100, 168, 20, 4, 4, "S")
    drawLabelValue("Detalle", payment.description || "Pago registrado en ForClinics", 26, 109, 154)

    pdf.setFillColor(15, 118, 110)
    pdf.roundedRect(124, 126, 64, 18, 4, 4, "F")
    pdf.setFont("helvetica", "bold")
    pdf.setFontSize(9)
    pdf.setTextColor(204, 251, 241)
    pdf.text("Monto del pago", 156, 133, { align: "center" })
    pdf.setFontSize(18)
    pdf.setTextColor(255, 255, 255)
    pdf.text(`$${paymentAmountLabel}`, 156, 140.5, { align: "center" })

    pdf.setFont("helvetica", "normal")
    pdf.setFontSize(11)
    pdf.setTextColor(15, 23, 42)
    pdf.text(`Metodo: ${methodLabel}`, 20, 132)

    pdf.setDrawColor(203, 213, 225)
    pdf.line(20, 152, 188, 152)
    pdf.setFontSize(9)
    pdf.setTextColor(100, 116, 139)
    pdf.text("Comprobante emitido desde ForClinics. Documento informativo no fiscal.", 104, 160, { align: "center" })

    const fileDate = payment.date.replaceAll("-", "")
    const patientSlug = patientName.replaceAll(/\s+/g, "-").toLowerCase()
    pdf.save(`comprobante-${patientSlug}-${fileDate}.pdf`)
  }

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
                  {format(new Date(`${payment.date}T12:00:00`), "dd MMM yyyy", { locale: es })}
                </TableCell>
                <TableCell>
                  {patient ? (
                    <button
                      onClick={() => onViewPatient?.(patient.id)}
                      className="font-medium text-primary hover:underline"
                    >
                      {patient.firstName} {patient.lastName}
                    </button>
                  ) : (
                    <span className="text-muted-foreground">Paciente no encontrado</span>
                  )}
                </TableCell>
                <TableCell className="max-w-[200px] truncate text-muted-foreground">
                  {isPackagePayment(payment) ? getPackageDisplayName(payment) : payment.description || "Sin descripcion"}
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
                  {isPackagePayment(payment) && <p className="mb-1 text-xs font-medium text-primary">Cuponera</p>}
                  {payment.status !== "pagado"
                    ? payment.method === "seguro"
                      ? "Seguro por cobrar"
                      : "Sin registrar"
                    : payment.method === "tarjeta" && payment.cardType
                      ? `Tarjeta de ${cardTypeLabels[payment.cardType] || payment.cardType}`
                      : methodLabels[payment.method] || payment.method}
                  {payment.status === "pagado" && payment.method === "tarjeta" && payment.cardBrand ? ` - ${payment.cardBrand}` : ""}
                </TableCell>
                <TableCell>
                  <div className="flex flex-col items-start gap-2">
                    <StatusBadge
                      status={payment.status}
                      className={payment.status === "pendiente" ? "border-rose-200 bg-rose-50 px-3 py-1 text-sm font-semibold text-rose-700" : undefined}
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => void handleEmitReceipt(payment)}
                      disabled={payment.status !== "pagado"}
                    >
                      <ReceiptText className="mr-2 h-3.5 w-3.5" />
                      Emitir comprobante
                    </Button>
                  </div>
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
                        onClick={() => {
                          if (payment.status !== "pagado") return
                          void handleEmitReceipt(payment)
                        }}
                        disabled={payment.status !== "pagado"}
                      >
                        <ReceiptText className="mr-2 h-4 w-4" />
                        Emitir comprobante
                      </DropdownMenuItem>
                      <DropdownMenuItem className="text-destructive" onClick={async () => await onDelete(payment.id)}>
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
