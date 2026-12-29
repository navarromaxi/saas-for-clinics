"use client"

import { useResettableState } from "@/hooks/use-resettable-state"

import { useState, useMemo, useCallback } from "react"
import { useRouter } from "next/navigation"
import { Plus, Printer } from "lucide-react"
import { Button } from "@/components/shared/async-button"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { PageHeader } from "@/components/shared/page-header"
import { SearchInput } from "@/components/shared/search-input"
import { PaymentTable } from "@/components/payments/payment-table"
import { PaymentForm } from "@/components/payments/payment-form"
import { PaymentSummary } from "@/components/payments/payment-summary"
import { ConfirmDialog } from "@/components/shared/confirm-dialog"
import { useClinic } from "@/lib/store"
import type { Payment } from "@/lib/types"
import { toast } from "sonner"

  const matchesMethodFilter = (methodFilterValue: string, payment: Payment) => {
    if (methodFilterValue === "todos") return true
    if (methodFilterValue === "tarjeta_credito") {
      return payment.method === "tarjeta" && payment.cardType === "credito"
    }
    if (methodFilterValue === "tarjeta_debito") {
      return payment.method === "tarjeta" && payment.cardType === "debito"
    }
    return payment.method === methodFilterValue
  }

export default function PagosPage() {
  const PAGE_SIZE = 10
  const router = useRouter()
  const { payments, patients, addPayment, updatePayment, deletePayment } = useClinic()
  const [formOpen, setFormOpen] = useState(false)
  const [editingPayment, setEditingPayment] = useState<Payment | null>(null)
  const [deleteId, setDeleteId] = useState<string | null>(null)
  const [search, setSearch] = useState("")
  const [statusFilter, setStatusFilter] = useState<string>("todos")
  const [methodFilter, setMethodFilter] = useState<string>("todos")
  const [visibleCount, setVisibleCount] = useResettableState(JSON.stringify([search, statusFilter, methodFilter]), PAGE_SIZE)


  const handleSearch = useCallback((value: string) => {
    setSearch(value)
  }, [])



  const filtered = useMemo(() => {
    let result = [...payments]

    if (search) {
      const q = search.toLowerCase()
      result = result.filter((p) => {
        const patient = patients.find((pt) => pt.id === p.patientId)
        const name = patient ? `${patient.firstName} ${patient.lastName}` : ""
        return (
          name.toLowerCase().includes(q) ||
          (p.description || "").toLowerCase().includes(q) ||
          p.amount.toString().includes(q)
        )
      })
    }

    if (statusFilter !== "todos") {
      result = result.filter((p) => p.status === statusFilter)
    }

    result = result.filter((p) => matchesMethodFilter(methodFilter, p))

    return result.sort((a, b) => b.date.localeCompare(a.date))
  }, [payments, patients, search, statusFilter, methodFilter])

  const summary = useMemo(() => {
    const totalPaid = payments
      .filter((p) => p.status === "pagado")
      .reduce((sum, p) => sum + p.amount, 0)
    const totalPending = payments
      .filter((p) => p.status === "pendiente")
      .reduce((sum, p) => sum + p.amount, 0)
    const totalVoided = payments
      .filter((p) => p.status === "anulado")
      .reduce((sum, p) => sum + p.amount, 0)
    return { totalPaid, totalPending, totalVoided }
  }, [payments])

  const visiblePayments = filtered.slice(0, visibleCount)

  

  const handleExportPDF = () => {
    window.print()
    toast.success("Reporte enviado a impresion")
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Pagos" description="Gestion de cobros y facturacion">
        <Button variant="outline" onClick={handleExportPDF} className="no-print">
          <Printer className="mr-2 h-4 w-4" />
          Exportar PDF
        </Button>
        <Button
          onClick={() => {
            setEditingPayment(null)
            setFormOpen(true)
          }}
          className="no-print"
        >
          <Plus className="mr-2 h-4 w-4" />
          Nuevo pago
        </Button>
      </PageHeader>

      <PaymentSummary {...summary} />

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center no-print">
        <SearchInput
          placeholder="Buscar por paciente, descripcion o monto..."
          onSearch={handleSearch}
          className="sm:max-w-xs"
        />
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="w-[160px]">
            <SelectValue placeholder="Estado" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="todos">Todos los estados</SelectItem>
            <SelectItem value="pagado">Pagado</SelectItem>
            <SelectItem value="pendiente">Pendiente</SelectItem>
            <SelectItem value="anulado">Anulado</SelectItem>
          </SelectContent>
        </Select>
        <Select value={methodFilter} onValueChange={setMethodFilter}>
          <SelectTrigger className="w-[160px]">
            <SelectValue placeholder="Metodo" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="todos">Todos los métodos</SelectItem>
            <SelectItem value="efectivo">Efectivo</SelectItem>
            <SelectItem value="tarjeta_debito">Tarjeta de Débito</SelectItem>
            <SelectItem value="tarjeta_credito">Tarjeta de Crédito</SelectItem>
            <SelectItem value="transferencia">Transferencia</SelectItem>
            <SelectItem value="seguro">Seguro</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <PaymentTable
        payments={visiblePayments}
        onDelete={(id) => setDeleteId(id)}
        onEdit={(payment) => {
          setEditingPayment(payment)
          setFormOpen(true)
        }}
        onViewPatient={(patientId) => router.push(`/pacientes/${patientId}`)}
      />

      {filtered.length > visiblePayments.length && (
        <div className="flex justify-center no-print">
          <Button variant="outline" onClick={() => setVisibleCount((prev) => prev + PAGE_SIZE)}>
            Cargar 10 mas
          </Button>
        </div>
      )}

      <PaymentForm
        open={formOpen}
        onOpenChange={(open) => {
          setFormOpen(open)
          if (!open) setEditingPayment(null)
        }}
        paymentToEdit={editingPayment}
        onSubmit={async (data) => {
          if (editingPayment) {
            await updatePayment(editingPayment.id, data)
            toast.success("Pago actualizado correctamente")
            return
          }
          await addPayment(data)
          toast.success(data.paymentKind === "cuponera" ? "Cuponera registrada correctamente" : "Pago registrado correctamente")
        }}
      />

      <ConfirmDialog
        open={!!deleteId}
        onOpenChange={(open) => !open && setDeleteId(null)}
        title="Eliminar pago"
        description="Esta accion no se puede deshacer. Se eliminara el registro del pago."
        confirmLabel="Eliminar"
        onConfirm={async () => {
          if (deleteId) {
            await deletePayment(deleteId)
            toast.success("Pago eliminado")
            setDeleteId(null)
          }
        }}
        variant="destructive"
      />
    </div>
  )
}

