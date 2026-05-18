"use client"

import { useEffect, useMemo, useState } from "react"
import { endOfDay, endOfMonth, format, parseISO, startOfDay, startOfMonth, subMonths } from "date-fns"
import { type DateRange } from "react-day-picker"
import { CalendarIcon } from "lucide-react"
import { PageHeader } from "@/components/shared/page-header"
import { useClinic } from "@/lib/store"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Calendar } from "@/components/ui/calendar"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Badge } from "@/components/ui/badge"
import { getPackageDisplayName, isPackagePayment } from "@/lib/payment-packages"
import { cn } from "@/lib/utils"

const REPORT_PAGE_SIZE = 5

type ReportListKey =
  | "branchSummary"
  | "expensesByCategory"
  | "incomeByMethod"
  | "incomeByCardBrand"
  | "pendingPayments"
  | "unassignedPayments"
  | "trend"

const DEFAULT_VISIBLE_ROWS: Record<ReportListKey, number> = {
  branchSummary: REPORT_PAGE_SIZE,
  expensesByCategory: REPORT_PAGE_SIZE,
  incomeByMethod: REPORT_PAGE_SIZE,
  incomeByCardBrand: REPORT_PAGE_SIZE,
  pendingPayments: REPORT_PAGE_SIZE,
  unassignedPayments: REPORT_PAGE_SIZE,
  trend: REPORT_PAGE_SIZE,
}

const paymentMethodLabel: Record<string, string> = {
  efectivo: "Efectivo",
  tarjeta: "Tarjeta",
  tarjeta_credito: "Tarjeta de Crédito",
  tarjeta_debito: "Tarjeta de Débito",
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

type ReportRange =
  | "mes_actual"
  | "mes_especifico"
  | "ultimos_6_meses"
  | "ultimos_12_meses"
  | "anio_actual"
  | "personalizado"

export default function ReportesPage() {
  const { patients, sessions, appointments, payments, expenses, branches } = useClinic()
  const [selectedRange, setSelectedRange] = useState<ReportRange>("mes_actual")
  const [selectedMonth, setSelectedMonth] = useState(format(new Date(), "yyyy-MM"))
  const [customRange, setCustomRange] = useState<DateRange | undefined>({
    from: startOfMonth(new Date()),
    to: endOfMonth(new Date()),
  })
  const currentMonth = format(new Date(), "yyyy-MM")
  const currentYear = format(new Date(), "yyyy")
  const [visibleRows, setVisibleRows] = useState(DEFAULT_VISIBLE_ROWS)

  const matchesDateFilter = (value: string) => {
    const parsed = parseISO(value)
    if (Number.isNaN(parsed.getTime())) return false

    if (selectedRange === "mes_actual") {
      return value.startsWith(currentMonth)
    }

    if (selectedRange === "mes_especifico") {
      return value.startsWith(selectedMonth)
    }

    if (selectedRange === "anio_actual") {
      return value.startsWith(currentYear)
    }

    if (selectedRange === "personalizado") {
      if (!customRange?.from || !customRange?.to) return true
      const start = startOfDay(customRange.from)
      const end = endOfDay(customRange.to)
      return parsed >= start && parsed <= end
    }

    const start =
      selectedRange === "ultimos_6_meses"
        ? startOfMonth(subMonths(new Date(), 5))
        : startOfMonth(subMonths(new Date(), 11))
    const end = endOfMonth(new Date())

    return parsed >= start && parsed <= end
  }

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
    const monthPayments = payments.filter((item) => matchesDateFilter(item.date) && item.status === "pagado")
    const monthExpenses = expenses.filter((item) => matchesDateFilter(item.date))
    const monthSessions = sessions.filter((item) => matchesDateFilter(item.date))
    const monthAppointments = appointments.filter((item) => matchesDateFilter(item.date))
    const monthPatients = patients.filter((item) => matchesDateFilter(item.createdAt))

    const income = monthPayments.reduce((sum, item) => sum + item.amount, 0)
    const expenseTotal = monthExpenses.reduce((sum, item) => sum + item.amount, 0)

    return {
      income,
      expenseTotal,
      net: income - expenseTotal,
      appointments: monthAppointments.length,
      sessions: monthSessions.length,
      newPatients: monthPatients.length,
      avgTicket: monthPayments.length > 0 ? income / monthPayments.length : 0,
    }
  }, [appointments, customRange, expenses, patients, payments, selectedRange, selectedMonth, sessions])

  const expensesByCategory = useMemo(() => {
    const summary = new Map<string, number>()
    for (const expense of expenses.filter((item) => matchesDateFilter(item.date))) {
      summary.set(expense.category, (summary.get(expense.category) ?? 0) + expense.amount)
    }
    return Array.from(summary.entries())
      .map(([category, amount]) => ({ category, amount }))
      .sort((a, b) => b.amount - a.amount)
  }, [customRange, expenses, selectedRange, selectedMonth])

  const incomeByMethod = useMemo(() => {
    const summary = new Map<string, number>()
    for (const payment of payments.filter((item) => matchesDateFilter(item.date) && item.status === "pagado")) {
      const key = payment.method === "tarjeta" && payment.cardType ? `tarjeta_${payment.cardType}` : payment.method
      summary.set(key, (summary.get(key) ?? 0) + payment.amount)
    }
    return Array.from(summary.entries())
      .map(([method, amount]) => ({ method, amount }))
      .sort((a, b) => b.amount - a.amount)
  }, [customRange, payments, selectedRange, selectedMonth])

  const incomeByCardBrand = useMemo(() => {
    const summary = new Map<string, number>()
    for (const payment of payments.filter((item) => matchesDateFilter(item.date) && item.status === "pagado")) {
      if (payment.method !== "tarjeta") continue
      const typeLabel =
        payment.cardType === "credito"
          ? "Crédito"
          : payment.cardType === "debito"
            ? "Débito"
            : "Otra"
      const brandLabel = payment.cardBrand?.trim() || "Sin marca"
      const key = `${typeLabel} - ${brandLabel}`
      summary.set(key, (summary.get(key) ?? 0) + payment.amount)
    }

    return Array.from(summary.entries())
      .map(([label, amount]) => ({ label, amount }))
      .sort((a, b) => b.amount - a.amount || a.label.localeCompare(b.label))
  }, [customRange, payments, selectedRange, selectedMonth])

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

  const branchSummary = useMemo(() => {
    return branches
      .filter((branch) => branch.isActive)
      .map((branch) => {
        const branchAppointments = appointments.filter(
          (item) => matchesDateFilter(item.date) && item.branchId === branch.id,
        )
        const branchSessions = sessions.filter(
          (item) => matchesDateFilter(item.date) && item.branchId === branch.id,
        )
        const branchPayments = payments.filter(
          (item) => matchesDateFilter(item.date) && item.branchId === branch.id && item.status === "pagado",
        )
        const branchExpenses = expenses.filter(
          (item) => matchesDateFilter(item.date) && item.branchId === branch.id,
        )

        const income = branchPayments.reduce((sum, item) => sum + item.amount, 0)
        const expenseTotal = branchExpenses.reduce((sum, item) => sum + item.amount, 0)

        return {
          id: branch.id,
          name: branch.name,
          appointments: branchAppointments.length,
          sessions: branchSessions.length,
          income,
          expenseTotal,
          net: income - expenseTotal,
        }
      })
      .sort((a, b) => b.income - a.income || a.name.localeCompare(b.name))
  }, [appointments, branches, customRange, expenses, payments, selectedRange, selectedMonth, sessions])

  const pendingPayments = useMemo(() => {
    return payments
      .filter((payment) => matchesDateFilter(payment.date))
      .filter((payment) => payment.status === "pendiente")
      .sort((a, b) => b.date.localeCompare(a.date))
      .map((payment) => ({
        ...payment,
        patientName:
          patients.find((patient) => patient.id === payment.patientId)
            ? `${patients.find((patient) => patient.id === payment.patientId)?.firstName} ${patients.find((patient) => patient.id === payment.patientId)?.lastName}`
            : "Paciente no encontrado",
        branchName: branches.find((branch) => branch.id === payment.branchId)?.name ?? "Sin sucursal",
      }))
  }, [branches, matchesDateFilter, patients, payments])

  const unassignedPayments = useMemo(() => {
    return payments
      .filter((payment) => matchesDateFilter(payment.date))
      .filter((payment) =>
        isPackagePayment(payment)
          ? (payment.linkedSessionIds ?? []).length === 0
          : !payment.sessionId &&
            (payment.dentalTreatmentIds?.length ?? 0) === 0,
      )
      .sort((a, b) => b.date.localeCompare(a.date))
      .map((payment) => ({
        ...payment,
        patientName:
          patients.find((patient) => patient.id === payment.patientId)
            ? `${patients.find((patient) => patient.id === payment.patientId)?.firstName} ${patients.find((patient) => patient.id === payment.patientId)?.lastName}`
            : "Paciente no encontrado",
        branchName: branches.find((branch) => branch.id === payment.branchId)?.name ?? "Sin sucursal",
      }))
  }, [branches, matchesDateFilter, patients, payments])

  useEffect(() => {
    setVisibleRows(DEFAULT_VISIBLE_ROWS)
  }, [selectedRange, selectedMonth, customRange?.from?.getTime(), customRange?.to?.getTime()])

  const handleLoadMore = (key: ReportListKey) => {
    setVisibleRows((prev) => ({
      ...prev,
      [key]: prev[key] + REPORT_PAGE_SIZE,
    }))
  }

  const customRangeLabel =
    customRange?.from && customRange?.to
      ? `${format(customRange.from, "dd/MM/yyyy")} - ${format(customRange.to, "dd/MM/yyyy")}`
      : customRange?.from
        ? `${format(customRange.from, "dd/MM/yyyy")} - ...`
        : "Seleccionar rango"

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Reportes" description="Indicadores operativos y financieros de la clinica">
        <div className="flex flex-col gap-2 sm:flex-row">
          <Select value={selectedRange} onValueChange={(value) => setSelectedRange(value as ReportRange)}>
            <SelectTrigger className="w-[220px]">
              <SelectValue placeholder="Seleccionar periodo" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="mes_actual">Mes actual</SelectItem>
              <SelectItem value="mes_especifico">Mes específico</SelectItem>
              <SelectItem value="ultimos_6_meses">Últimos 6 meses</SelectItem>
              <SelectItem value="ultimos_12_meses">Últimos 12 meses</SelectItem>
              <SelectItem value="anio_actual">Año actual</SelectItem>
              <SelectItem value="personalizado">Personalizado</SelectItem>
            </SelectContent>
          </Select>
          {selectedRange === "mes_especifico" && (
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
          )}
          {selectedRange === "personalizado" && (
            <Popover>
              <PopoverTrigger asChild>
                <Button
                  variant="outline"
                  className={cn(
                    "w-full justify-start text-left font-normal sm:w-[320px]",
                    !customRange?.from && "text-muted-foreground",
                  )}
                >
                  <CalendarIcon className="mr-2 h-4 w-4" />
                  {customRangeLabel}
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-auto p-0" align="start">
                <Calendar
                  mode="range"
                  selected={customRange}
                  onSelect={setCustomRange}
                  numberOfMonths={2}
                  defaultMonth={customRange?.from}
                />
              </PopoverContent>
            </Popover>
          )}
        </div>
      </PageHeader>

      <section className="flex flex-col gap-4">
        <div>
          <h2 className="text-lg font-semibold text-foreground">Indicadores operativos</h2>
          <p className="text-sm text-muted-foreground">Actividad clínica del periodo seleccionado.</p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Card>
            <CardContent className="p-4">
              <p className="text-sm text-muted-foreground">Turnos del periodo</p>
              <p className="text-2xl font-bold">{metrics.appointments}</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <p className="text-sm text-muted-foreground">Sesiones del periodo</p>
              <p className="text-2xl font-bold">{metrics.sessions}</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <p className="text-sm text-muted-foreground">Pacientes nuevos del periodo</p>
              <p className="text-2xl font-bold">{metrics.newPatients}</p>
            </CardContent>
          </Card>
        </div>
      </section>

      <section className="flex flex-col gap-4">
        <div>
          <h2 className="text-lg font-semibold text-foreground">Indicadores financieros</h2>
          <p className="text-sm text-muted-foreground">Cobros, gastos y rentabilidad del periodo seleccionado.</p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Card>
            <CardContent className="p-4">
              <p className="text-sm text-muted-foreground">Ganancia neta del periodo</p>
              <p className={`text-2xl font-bold ${metrics.net >= 0 ? "text-emerald-600" : "text-rose-600"}`}>
                ${metrics.net.toLocaleString("es-AR")}
              </p>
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
              <p className="text-sm text-muted-foreground">Gastos del periodo</p>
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
      </section>

      <section className="flex flex-col gap-4">
        <div>
          <h2 className="text-lg font-semibold text-foreground">Desglose por sucursal</h2>
          <p className="text-sm text-muted-foreground">Resumen operativo y financiero por sede para el periodo seleccionado.</p>
        </div>
        <Card>
          <CardContent className="pt-6">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Sucursal</TableHead>
                  <TableHead className="text-right">Turnos</TableHead>
                  <TableHead className="text-right">Sesiones</TableHead>
                  <TableHead className="text-right">Ingresos</TableHead>
                  <TableHead className="text-right">Gastos</TableHead>
                  <TableHead className="text-right">Neto</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {branchSummary.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} className="text-center text-muted-foreground">
                      No hay sucursales activas para mostrar.
                    </TableCell>
                  </TableRow>
                ) : branchSummary.slice(0, visibleRows.branchSummary).map((branch) => (
                  <TableRow key={branch.id}>
                    <TableCell className="font-medium">{branch.name}</TableCell>
                    <TableCell className="text-right tabular-nums">{branch.appointments}</TableCell>
                    <TableCell className="text-right tabular-nums">{branch.sessions}</TableCell>
                    <TableCell className="text-right tabular-nums">${branch.income.toLocaleString("es-AR")}</TableCell>
                    <TableCell className="text-right tabular-nums">${branch.expenseTotal.toLocaleString("es-AR")}</TableCell>
                    <TableCell className={`text-right font-semibold tabular-nums ${branch.net >= 0 ? "text-emerald-600" : "text-rose-600"}`}>
                      ${branch.net.toLocaleString("es-AR")}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            {branchSummary.length > visibleRows.branchSummary ? (
              <div className="mt-4 flex justify-center">
                <Button variant="outline" onClick={() => handleLoadMore("branchSummary")}>
                  Cargar 5 mas
                </Button>
              </div>
            ) : null}
          </CardContent>
        </Card>
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Gastos por categoría</CardTitle>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Categoría</TableHead>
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
                ) : expensesByCategory.slice(0, visibleRows.expensesByCategory).map((row) => (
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
            {expensesByCategory.length > visibleRows.expensesByCategory ? (
              <div className="mt-4 flex justify-center">
                <Button variant="outline" onClick={() => handleLoadMore("expensesByCategory")}>
                  Cargar 5 mas
                </Button>
              </div>
            ) : null}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Ingresos por método de pago</CardTitle>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Método</TableHead>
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
                ) : incomeByMethod.slice(0, visibleRows.incomeByMethod).map((row) => (
                  <TableRow key={row.method}>
                    <TableCell>{paymentMethodLabel[row.method] || row.method}</TableCell>
                    <TableCell className="text-right font-semibold tabular-nums">
                      ${row.amount.toLocaleString("es-AR")}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            {incomeByMethod.length > visibleRows.incomeByMethod ? (
              <div className="mt-4 flex justify-center">
                <Button variant="outline" onClick={() => handleLoadMore("incomeByMethod")}>
                  Cargar 5 mas
                </Button>
              </div>
            ) : null}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Ingresos por tarjeta</CardTitle>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Tarjeta</TableHead>
                <TableHead className="text-right">Monto</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {incomeByCardBrand.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={2} className="text-center text-muted-foreground">
                    Sin cobros con tarjeta para el periodo seleccionado.
                  </TableCell>
                </TableRow>
              ) : incomeByCardBrand.slice(0, visibleRows.incomeByCardBrand).map((row) => (
                <TableRow key={row.label}>
                  <TableCell>{row.label}</TableCell>
                  <TableCell className="text-right font-semibold tabular-nums">
                    ${row.amount.toLocaleString("es-AR")}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          {incomeByCardBrand.length > visibleRows.incomeByCardBrand ? (
            <div className="mt-4 flex justify-center">
              <Button variant="outline" onClick={() => handleLoadMore("incomeByCardBrand")}>
                Cargar 5 mas
              </Button>
            </div>
          ) : null}
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Pagos pendientes</CardTitle>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Fecha</TableHead>
                  <TableHead>Paciente</TableHead>
                  <TableHead>Concepto</TableHead>
                  <TableHead>Sucursal</TableHead>
                  <TableHead className="text-right">Monto</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {pendingPayments.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} className="text-center text-muted-foreground">
                      No hay pagos pendientes para el periodo seleccionado.
                    </TableCell>
                  </TableRow>
                ) : pendingPayments.slice(0, visibleRows.pendingPayments).map((payment) => (
                  <TableRow key={payment.id}>
                    <TableCell>{format(parseISO(payment.date), "dd/MM/yyyy")}</TableCell>
                    <TableCell>{payment.patientName}</TableCell>
                    <TableCell>{payment.description || "Pago pendiente"}</TableCell>
                    <TableCell>{payment.branchName}</TableCell>
                    <TableCell className="text-right font-semibold tabular-nums">
                      ${payment.amount.toLocaleString("es-AR")}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            {pendingPayments.length > visibleRows.pendingPayments ? (
              <div className="mt-4 flex justify-center">
                <Button variant="outline" onClick={() => handleLoadMore("pendingPayments")}>
                  Cargar 5 mas
                </Button>
              </div>
            ) : null}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Pagos individuales sin sesion asociada</CardTitle>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Fecha</TableHead>
                  <TableHead>Paciente / Cuenta</TableHead>
                  <TableHead>Tipo</TableHead>
                  <TableHead>Sucursal</TableHead>
                  <TableHead className="text-right">Monto</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {unassignedPayments.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} className="text-center text-muted-foreground">
                      No hay pagos individuales sin sesion asociada para el periodo seleccionado.
                    </TableCell>
                  </TableRow>
                ) : unassignedPayments.slice(0, visibleRows.unassignedPayments).map((payment) => (
                  <TableRow key={payment.id}>
                    <TableCell>{format(parseISO(payment.date), "dd/MM/yyyy")}</TableCell>
                    <TableCell>{payment.accountName?.trim() || payment.patientName}</TableCell>
                    <TableCell>
                      {isPackagePayment(payment) ? getPackageDisplayName(payment) : (payment.description || "Pago individual")}
                    </TableCell>
                    <TableCell>{payment.branchName}</TableCell>
                    <TableCell className="text-right tabular-nums">${payment.amount.toLocaleString("es-AR")}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            {unassignedPayments.length > visibleRows.unassignedPayments ? (
              <div className="mt-4 flex justify-center">
                <Button variant="outline" onClick={() => handleLoadMore("unassignedPayments")}>
                  Cargar 5 mas
                </Button>
              </div>
            ) : null}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
            <CardTitle className="text-base">Tendencia últimos 6 meses</CardTitle>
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
              {trend.slice(0, visibleRows.trend).map((row) => (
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
          {trend.length > visibleRows.trend ? (
            <div className="mt-4 flex justify-center">
              <Button variant="outline" onClick={() => handleLoadMore("trend")}>
                Cargar 5 mas
              </Button>
            </div>
          ) : null}
        </CardContent>
      </Card>
    </div>
  )
}
