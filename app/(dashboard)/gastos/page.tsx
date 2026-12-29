"use client"

import { useResettableState } from "@/hooks/use-resettable-state"

import { AsyncForm } from "@/components/shared/async-form"
import { useMemo, useState } from "react"
import { z } from "zod"
import { zodResolver } from "@hookform/resolvers/zod"
import { useForm } from "react-hook-form"
import { format, parseISO } from "date-fns"
import { Plus, Pencil, Trash2 } from "lucide-react"
import { toast } from "sonner"
import { useClinic } from "@/lib/store"
import type { Expense, ExpenseCategory } from "@/lib/types"
import { PageHeader } from "@/components/shared/page-header"
import { SearchInput } from "@/components/shared/search-input"
import { Button } from "@/components/shared/async-button"
import { Card, CardContent } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Badge } from "@/components/ui/badge"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"

const categoryOptions: Array<{ value: ExpenseCategory; label: string }> = [
  { value: "alquiler", label: "Alquiler" },
  { value: "sueldos", label: "Sueldos" },
  { value: "insumos", label: "Insumos" },
  { value: "servicios", label: "Servicios" },
  { value: "equipamiento", label: "Equipamiento" },
  { value: "marketing", label: "Marketing" },
  { value: "otros", label: "Otros" },
]

const expenseSchema = z.object({
  branchId: z.string().min(1, "Seleccione una sucursal"),
  date: z.string().min(1, "Ingrese la fecha"),
  category: z.enum(["alquiler", "sueldos", "insumos", "servicios", "equipamiento", "marketing", "otros"], {
    required_error: "Seleccione una categoria",
  }),
  amount: z.coerce.number().positive("El monto debe ser mayor a 0"),
  description: z.string().min(3, "Ingrese una descripcion"),
  notes: z.string().optional(),
})

type ExpenseFormData = z.infer<typeof expenseSchema>
type ExpensePeriodFilter = "todos" | "mes_actual" | "mes_especifico" | "anio_actual" | "anio_anterior"

export default function GastosPage() {
  const PAGE_SIZE = 10
  const { expenses, addExpense, updateExpense, deleteExpense, branches } = useClinic()
  const activeBranches = branches.filter((branch) => branch.isActive)
  const [search, setSearch] = useState("")
  const [categoryFilter, setCategoryFilter] = useState<string>("todas")
  const [branchFilter, setBranchFilter] = useState<string>("todas")
  const [periodFilter, setPeriodFilter] = useState<ExpensePeriodFilter>("mes_actual")
  const [selectedMonth, setSelectedMonth] = useState(format(new Date(), "yyyy-MM"))
  const [formOpen, setFormOpen] = useState(false)
  const [editingExpense, setEditingExpense] = useState<Expense | null>(null)
  const [visibleCount, setVisibleCount] = useResettableState(JSON.stringify([search, categoryFilter, branchFilter, periodFilter, selectedMonth]), PAGE_SIZE)


  const form = useForm<ExpenseFormData>({
    resolver: zodResolver(expenseSchema),
    defaultValues: {
      branchId: activeBranches[0]?.id ?? "",
      date: format(new Date(), "yyyy-MM-dd"),
      category: "insumos",
      amount: 0,
      description: "",
      notes: "",
    },
  })

  const filteredExpenses = useMemo(() => {
    const currentMonth = format(new Date(), "yyyy-MM")
    const currentYear = format(new Date(), "yyyy")
    const previousYear = String(Number(currentYear) - 1)

    let result = [...expenses]
    result = result.filter((expense) => {
      if (periodFilter === "todos") return true
      if (periodFilter === "mes_actual") return expense.date.startsWith(currentMonth)
      if (periodFilter === "mes_especifico") return expense.date.startsWith(selectedMonth)
      if (periodFilter === "anio_actual") return expense.date.startsWith(currentYear)
      if (periodFilter === "anio_anterior") return expense.date.startsWith(previousYear)
      return true
    })
    if (branchFilter !== "todas") {
      result = result.filter((expense) => expense.branchId === branchFilter)
    }
    if (search) {
      const q = search.toLowerCase()
      result = result.filter((expense) =>
        expense.description.toLowerCase().includes(q) ||
        (expense.notes || "").toLowerCase().includes(q),
      )
    }
    if (categoryFilter !== "todas") {
      result = result.filter((expense) => expense.category === categoryFilter)
    }
    return result.sort((a, b) => b.date.localeCompare(a.date))
  }, [branchFilter, categoryFilter, expenses, periodFilter, search, selectedMonth])

  const visibleExpenses = filteredExpenses.slice(0, visibleCount)

  

  const periodExpense = useMemo(
    () => filteredExpenses.reduce((sum, expense) => sum + expense.amount, 0),
    [filteredExpenses],
  )

  const groupedByCategory = useMemo(() => {
    const summary = new Map<string, number>()
    for (const expense of filteredExpenses) {
      const current = summary.get(expense.category) ?? 0
      summary.set(expense.category, current + expense.amount)
    }
    return Array.from(summary.entries())
      .map(([category, amount]) => ({ category, amount }))
      .sort((a, b) => b.amount - a.amount)
  }, [filteredExpenses])

  const availableMonths = useMemo(() => {
    const months = new Set<string>()
    for (const expense of expenses) {
      if (expense.date?.length >= 7) months.add(expense.date.slice(0, 7))
    }
    if (months.size === 0) months.add(format(new Date(), "yyyy-MM"))
    return Array.from(months).sort((a, b) => b.localeCompare(a))
  }, [expenses])

  const periodLabel = useMemo(() => {
    if (periodFilter === "todos") return "todos los periodos"
    if (periodFilter === "mes_actual") return "el mes actual"
    if (periodFilter === "mes_especifico") {
      const parsed = parseISO(`${selectedMonth}-01`)
      return Number.isNaN(parsed.getTime()) ? "el mes seleccionado" : format(parsed, "MMMM yyyy")
    }
    if (periodFilter === "anio_actual") return "el año actual"
    return "el año anterior"
  }, [periodFilter, selectedMonth])

  const branchLabel =
    branchFilter === "todas"
      ? "todas las sucursales"
      : activeBranches.find((branch) => branch.id === branchFilter)?.name ?? "la sucursal seleccionada"

  const openCreate = () => {
    setEditingExpense(null)
    form.reset({
      date: format(new Date(), "yyyy-MM-dd"),
      branchId: activeBranches[0]?.id ?? "",
      category: "insumos",
      amount: 0,
      description: "",
      notes: "",
    })
    setFormOpen(true)
  }

  const openEdit = (expense: Expense) => {
    setEditingExpense(expense)
    form.reset({
      date: expense.date,
      branchId: expense.branchId ?? activeBranches[0]?.id ?? "",
      category: expense.category,
      amount: expense.amount,
      description: expense.description,
      notes: expense.notes || "",
    })
    setFormOpen(true)
  }

  const handleSubmit = async (data: ExpenseFormData) => {
    if (editingExpense) {
      await updateExpense(editingExpense.id, data)
      toast.success("Gasto actualizado")
    } else {
      await addExpense(data)
      toast.success("Gasto registrado")
    }
    setFormOpen(false)
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Gastos" description="Registra y controla los egresos de la clinica">
        <Button onClick={openCreate}>
          <Plus className="mr-2 h-4 w-4" />
          Nuevo gasto
        </Button>
      </PageHeader>

      <div className="grid gap-4 sm:grid-cols-2">
        <Card>
          <CardContent className="p-4">
            <p className="text-sm text-muted-foreground">Gasto de {periodLabel}</p>
            <p className="text-2xl font-bold text-rose-600">${periodExpense.toLocaleString("es-AR")}</p>
            <p className="text-xs text-muted-foreground">{branchLabel}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-sm text-muted-foreground">Categorias con gastos</p>
            <p className="text-2xl font-bold">{groupedByCategory.length}</p>
            <p className="text-xs text-muted-foreground">{branchLabel}</p>
          </CardContent>
        </Card>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <SearchInput
          placeholder="Buscar gasto por descripcion o nota..."
          onSearch={setSearch}
          className="sm:max-w-xs"
        />
        <Select value={categoryFilter} onValueChange={setCategoryFilter}>
          <SelectTrigger className="w-[190px]">
            <SelectValue placeholder="Categoria" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="todas">Todas las categorias</SelectItem>
            {categoryOptions.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={branchFilter} onValueChange={setBranchFilter}>
          <SelectTrigger className="w-[190px]">
            <SelectValue placeholder="Sucursal" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="todas">Todas las sucursales</SelectItem>
            {activeBranches.map((branch) => (
              <SelectItem key={branch.id} value={branch.id}>
                {branch.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={periodFilter} onValueChange={(value) => setPeriodFilter(value as ExpensePeriodFilter)}>
          <SelectTrigger className="w-[190px]">
            <SelectValue placeholder="Periodo" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="mes_actual">Mes actual</SelectItem>
            <SelectItem value="mes_especifico">Mes especifico</SelectItem>
            <SelectItem value="anio_actual">Año actual</SelectItem>
            <SelectItem value="anio_anterior">Año anterior</SelectItem>
            <SelectItem value="todos">Todos</SelectItem>
          </SelectContent>
        </Select>
        {periodFilter === "mes_especifico" && (
          <Select value={selectedMonth} onValueChange={setSelectedMonth}>
            <SelectTrigger className="w-[190px]">
              <SelectValue placeholder="Seleccionar mes" />
            </SelectTrigger>
            <SelectContent>
              {availableMonths.map((month) => (
                <SelectItem key={month} value={month}>
                  {format(parseISO(`${month}-01`), "MMMM yyyy")}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
      </div>

      <div className="rounded-lg border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Fecha</TableHead>
              <TableHead>Categoria</TableHead>
              <TableHead>Sucursal</TableHead>
              <TableHead>Descripcion</TableHead>
              <TableHead className="text-right">Monto</TableHead>
              <TableHead className="w-[120px] text-right">Acciones</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filteredExpenses.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6} className="text-center text-muted-foreground">
                  No hay gastos para mostrar.
                </TableCell>
              </TableRow>
            ) : visibleExpenses.map((expense) => (
              <TableRow key={expense.id}>
                <TableCell className="font-medium">{expense.date}</TableCell>
                <TableCell>
                  <Badge variant="outline">
                    {categoryOptions.find((option) => option.value === expense.category)?.label || expense.category}
                  </Badge>
                </TableCell>
                <TableCell>
                  {branches.find((branch) => branch.id === expense.branchId)?.name ?? "Sin sucursal"}
                </TableCell>
                <TableCell>
                  <p>{expense.description}</p>
                  {expense.notes ? <p className="text-xs text-muted-foreground">{expense.notes}</p> : null}
                </TableCell>
                <TableCell className="text-right font-semibold tabular-nums">
                  ${expense.amount.toLocaleString("es-AR")}
                </TableCell>
                <TableCell>
                  <div className="flex justify-end gap-1">
                    <Button size="icon" variant="ghost" onClick={() => openEdit(expense)}>
                      <Pencil className="h-4 w-4" />
                      <span className="sr-only">Editar gasto</span>
                    </Button>
                    <Button
                      size="icon"
                      variant="ghost"
                      className="text-destructive"
                      onClick={async () => {
                        await deleteExpense(expense.id)
                        toast.success("Gasto eliminado")
                      }}
                    >
                      <Trash2 className="h-4 w-4" />
                      <span className="sr-only">Eliminar gasto</span>
                    </Button>
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      {filteredExpenses.length > visibleExpenses.length && (
        <div className="flex justify-center">
          <Button variant="outline" onClick={() => setVisibleCount((prev) => prev + PAGE_SIZE)}>
            Cargar 10 mas
          </Button>
        </div>
      )}

      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent className="sm:max-w-[520px]">
          <DialogHeader>
            <DialogTitle>{editingExpense ? "Editar gasto" : "Nuevo gasto"}</DialogTitle>
          </DialogHeader>
          <Form {...form}>
            <AsyncForm onSubmit={form.handleSubmit(handleSubmit)} className="flex flex-col gap-4">
              <div className="grid grid-cols-2 gap-4">
                <FormField
                  control={form.control}
                  name="branchId"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Sucursal</FormLabel>
                      <Select onValueChange={field.onChange} value={field.value}>
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue placeholder="Seleccionar sucursal" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          {activeBranches.map((branch) => (
                            <SelectItem key={branch.id} value={branch.id}>
                              {branch.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="date"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Fecha</FormLabel>
                      <FormControl>
                        <Input type="date" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="amount"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Monto</FormLabel>
                      <FormControl>
                        <Input type="number" min={0} step={100} {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>

              <FormField
                control={form.control}
                name="category"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Categoria</FormLabel>
                    <Select onValueChange={field.onChange} value={field.value}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="Seleccionar categoria" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {categoryOptions.map((option) => (
                          <SelectItem key={option.value} value={option.value}>
                            {option.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="description"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Descripcion</FormLabel>
                    <FormControl>
                      <Input placeholder="Ej: Alquiler consultorio de febrero" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="notes"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Notas (opcional)</FormLabel>
                    <FormControl>
                      <Textarea rows={3} placeholder="Detalle adicional..." {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="outline" onClick={() => setFormOpen(false)}>
                  Cancelar
                </Button>
                <Button type="submit">
                  {editingExpense ? "Guardar cambios" : "Registrar gasto"}
                </Button>
              </div>
            </AsyncForm>
          </Form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
