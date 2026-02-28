"use client"

import { useMemo, useState } from "react"
import { format, subMonths } from "date-fns"
import { PageHeader } from "@/components/shared/page-header"
import { useClinic } from "@/lib/store"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Badge } from "@/components/ui/badge"

const paymentMethodLabel: Record<string, string> = {
  efectivo: "Efectivo",
  tarjeta: "Tarjeta",
  tarjeta_credito: "Tarjeta de Credito",
  tarjeta_debito: "Tarjeta de Debito",
  transferencia: "Transferencia",
  seguro: "Seguro",
}

const expenseCategoryLabel: Record<string, string> = {
  alquiler: "Alquiler",
  sueldos: "Sueldos",
  insumos: "Insumos",
  servicios: "Servicios",
  equipamiento: "Equipamiento",
  marketing: "Marketing",
  otros: "Otros",
}

function toMonthName(month: string) {
  const [year, monthNumber] = month.split("-")
  const date = new Date(Number(year), Number(monthNumber) - 1, 1)
  return format(date, "MMM yyyy")
}

export default function ReportesPage() {
  const { patients, sessions, payments, expenses } = useClinic()
  const [selectedMonth, setSelectedMonth] = useState(format(new Date(), "yyyy-MM"))

  const availableMonths = useMemo(() => {
    const months = new Set<string>()
    for (const payment of payments) months.add(payment.date.slice(0, 7))
    for (const expense of expenses) months.add(expense.date.slice(0, 7))
    for (const session of sessions) months.add(session.date.slice(0, 7))
    for (const patient of patients) months.add(patient.createdAt.slice(0, 7))
    if (months.size === 0) months.add(format(new Date(), "yyyy-MM"))
    return Array.from(months).sort((a, b) => b.localeCompare(a))
  }, [expenses, patients, payments, sessions])

  const metrics = useMemo(() => {
    const monthPayments = payments.filter((item) => item.date.startsWith(selectedMonth) && item.status === "pagado")
    const monthExpenses = expenses.filter((item) => item.date.startsWith(selectedMonth))
    const monthSessions = sessions.filter((item) => item.date.startsWith(selectedMonth))
    const monthPatients = patients.filter((item) => item.createdAt.startsWith(selectedMonth))

    const income = monthPayments.reduce((sum, item) => sum + item.amount, 0)
    const expenseTotal = monthExpenses.reduce((sum, item) => sum + item.amount, 0)

    return {
      income,
      expenseTotal,
      net: income - expenseTotal,
      sessions: monthSessions.length,
      newPatients: monthPatients.length,
      avgTicket: monthPayments.length > 0 ? income / monthPayments.length : 0,
    }
  }, [expenses, patients, payments, selectedMonth, sessions])

  const expensesByCategory = useMemo(() => {
    const summary = new Map<string, number>()
    for (const expense of expenses.filter((item) => item.date.startsWith(selectedMonth))) {
      summary.set(expense.category, (summary.get(expense.category) ?? 0) + expense.amount)
    }
    return Array.from(summary.entries())
      .map(([category, amount]) => ({ category, amount }))
      .sort((a, b) => b.amount - a.amount)
  }, [expenses, selectedMonth])

  const incomeByMethod = useMemo(() => {
    const summary = new Map<string, number>()
    for (const payment of payments.filter((item) => item.date.startsWith(selectedMonth) && item.status === "pagado")) {
      const key = payment.method === "tarjeta" && payment.cardType ? `tarjeta_${payment.cardType}` : payment.method
      summary.set(key, (summary.get(key) ?? 0) + payment.amount)
    }
    return Array.from(summary.entries())
      .map(([method, amount]) => ({ method, amount }))
      .sort((a, b) => b.amount - a.amount)
  }, [payments, selectedMonth])

  const trend = useMemo(() => {
    const now = new Date()
    return Array.from({ length: 6 }).map((_, index) => {
      const month = format(subMonths(now, 5 - index), "yyyy-MM")
      const income = payments
        .filter((item) => item.date.startsWith(month) && item.status === "pagado")
        .reduce((sum, item) => sum + item.amount, 0)
      const expenseTotal = expenses
        .filter((item) => item.date.startsWith(month))
        .reduce((sum, item) => sum + item.amount, 0)
      const sessionsCount = sessions.filter((item) => item.date.startsWith(month)).length

      return {
        month,
        income,
        expenseTotal,
        net: income - expenseTotal,
        sessions: sessionsCount,
      }
    })
  }, [expenses, payments, sessions])

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Reportes" description="Indicadores operativos y financieros de la clinica">
        <Select value={selectedMonth} onValueChange={setSelectedMonth}>
          <SelectTrigger className="w-[180px]">
            <SelectValue placeholder="Seleccionar mes" />
          </SelectTrigger>
          <SelectContent>
            {availableMonths.map((month) => (
              <SelectItem key={month} value={month}>
                {toMonthName(month)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </PageHeader>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Card>
          <CardContent className="p-4">
            <p className="text-sm text-muted-foreground">Ganancia neta mensual</p>
            <p className={`text-2xl font-bold ${metrics.net >= 0 ? "text-emerald-600" : "text-rose-600"}`}>
              ${metrics.net.toLocaleString("es-AR")}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-sm text-muted-foreground">Sesiones del mes</p>
            <p className="text-2xl font-bold">{metrics.sessions}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-sm text-muted-foreground">Pacientes nuevos del mes</p>
            <p className="text-2xl font-bold">{metrics.newPatients}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-sm text-muted-foreground">Ingresos cobrados</p>
            <p className="text-2xl font-bold text-emerald-600">${metrics.income.toLocaleString("es-AR")}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-sm text-muted-foreground">Gastos del mes</p>
            <p className="text-2xl font-bold text-rose-600">${metrics.expenseTotal.toLocaleString("es-AR")}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-sm text-muted-foreground">Ticket promedio cobrado</p>
            <p className="text-2xl font-bold">${Math.round(metrics.avgTicket).toLocaleString("es-AR")}</p>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Gastos por categoria</CardTitle>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Categoria</TableHead>
                  <TableHead className="text-right">Monto</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {expensesByCategory.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={2} className="text-center text-muted-foreground">
                      Sin gastos para el mes seleccionado.
                    </TableCell>
                  </TableRow>
                ) : expensesByCategory.map((row) => (
                  <TableRow key={row.category}>
                    <TableCell>
                      <Badge variant="outline">{expenseCategoryLabel[row.category] || row.category}</Badge>
                    </TableCell>
                    <TableCell className="text-right font-semibold tabular-nums">
                      ${row.amount.toLocaleString("es-AR")}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Ingresos por metodo de pago</CardTitle>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Metodo</TableHead>
                  <TableHead className="text-right">Monto</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {incomeByMethod.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={2} className="text-center text-muted-foreground">
                      Sin ingresos pagados para el mes seleccionado.
                    </TableCell>
                  </TableRow>
                ) : incomeByMethod.map((row) => (
                  <TableRow key={row.method}>
                    <TableCell>{paymentMethodLabel[row.method] || row.method}</TableCell>
                    <TableCell className="text-right font-semibold tabular-nums">
                      ${row.amount.toLocaleString("es-AR")}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Tendencia ultimos 6 meses</CardTitle>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Mes</TableHead>
                <TableHead className="text-right">Ingresos</TableHead>
                <TableHead className="text-right">Gastos</TableHead>
                <TableHead className="text-right">Neto</TableHead>
                <TableHead className="text-right">Sesiones</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {trend.map((row) => (
                <TableRow key={row.month}>
                  <TableCell>{toMonthName(row.month)}</TableCell>
                  <TableCell className="text-right tabular-nums">${row.income.toLocaleString("es-AR")}</TableCell>
                  <TableCell className="text-right tabular-nums">${row.expenseTotal.toLocaleString("es-AR")}</TableCell>
                  <TableCell className={`text-right font-semibold tabular-nums ${row.net >= 0 ? "text-emerald-600" : "text-rose-600"}`}>
                    ${row.net.toLocaleString("es-AR")}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{row.sessions}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  )
}
