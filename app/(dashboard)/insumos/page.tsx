"use client"

import { AsyncForm } from "@/components/shared/async-form"
import { useMemo, useState } from "react"
import { format } from "date-fns"
import { Boxes, PackagePlus, Pencil, ToggleLeft, ToggleRight, Trash2 } from "lucide-react"
import { toast } from "sonner"
import { z } from "zod"
import { zodResolver } from "@hookform/resolvers/zod"
import { useForm, useWatch } from "react-hook-form"
import { useClinic } from "@/lib/store"
import type { Supply, SupplyCategory, SupplyMovementType, SupplyUnit } from "@/lib/types"
import { PageHeader } from "@/components/shared/page-header"
import { SearchInput } from "@/components/shared/search-input"
import { Button } from "@/components/shared/async-button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"

const PAGE_SIZE = 10
const GENERAL_BRANCH_VALUE = "__general__"

const categoryOptions: Array<{ value: SupplyCategory; label: string }> = [
  { value: "consumible", label: "Consumible" },
  { value: "instrumental", label: "Instrumental" },
  { value: "esterilizacion", label: "Esterilización" },
  { value: "proteccion", label: "Protección" },
  { value: "ortodoncia", label: "Ortodoncia" },
  { value: "otros", label: "Otros" },
]

const unitOptions: Array<{ value: SupplyUnit; label: string }> = [
  { value: "unidad", label: "Unidad" },
  { value: "caja", label: "Caja" },
  { value: "ml", label: "Ml" },
  { value: "g", label: "Gramos" },
  { value: "par", label: "Par" },
  { value: "kit", label: "Kit" },
]

const movementTypeOptions: Array<{ value: SupplyMovementType; label: string }> = [
  { value: "ingreso", label: "Ingreso" },
  { value: "egreso", label: "Egreso" },
  { value: "ajuste", label: "Ajuste" },
]

const supplySchema = z.object({
  branchId: z.string().optional(),
  name: z.string().min(2, "Ingresa el nombre del insumo"),
  category: z.enum(["consumible", "instrumental", "esterilizacion", "proteccion", "ortodoncia", "otros"]),
  unit: z.enum(["unidad", "caja", "ml", "g", "par", "kit"]),
  currentStock: z.coerce.number().min(0, "El stock no puede ser negativo"),
  minimumStock: z.coerce.number().min(0, "El stock mínimo no puede ser negativo"),
  unitCost: z.union([z.coerce.number().min(0), z.nan()]).optional(),
  supplier: z.string().optional(),
  description: z.string().optional(),
  isActive: z.boolean(),
})

const movementSchema = z.object({
  supplyId: z.string().min(1, "Selecciona un insumo"),
  branchId: z.string().optional(),
  type: z.enum(["ingreso", "egreso", "ajuste"]),
  quantity: z.coerce.number().min(0, "Ingresa una cantidad válida"),
  unitCost: z.union([z.coerce.number().min(0), z.nan()]).optional(),
  notes: z.string().optional(),
  date: z.string().min(1, "Ingresa la fecha"),
})

type SupplyFormData = z.infer<typeof supplySchema>
type MovementFormData = z.infer<typeof movementSchema>

function getSupplyStatus(supply: Supply) {
  if (supply.currentStock <= 0) return { label: "Sin stock", tone: "destructive" as const }
  if (supply.currentStock <= supply.minimumStock) return { label: "Bajo stock", tone: "outline" as const }
  return { label: "OK", tone: "default" as const }
}

export default function InsumosPage() {
  const { supplies, supplyMovements, branches, addSupply, updateSupply, deleteSupply, addSupplyMovement, clinic } = useClinic()
  const activeBranches = branches.filter((branch) => branch.isActive)
  const [search, setSearch] = useState("")
  const [categoryFilter, setCategoryFilter] = useState<string>("todas")
  const [stockFilter, setStockFilter] = useState<string>("todos")
  const [supplyFormOpen, setSupplyFormOpen] = useState(false)
  const [movementFormOpen, setMovementFormOpen] = useState(false)
  const [editingSupply, setEditingSupply] = useState<Supply | null>(null)
  const [movementSupply, setMovementSupply] = useState<Supply | null>(null)
  const [visibleSupplies, setVisibleSupplies] = useState(PAGE_SIZE)
  const [visibleMovements, setVisibleMovements] = useState(PAGE_SIZE)

  const supplyForm = useForm<SupplyFormData>({
    resolver: zodResolver(supplySchema),
    defaultValues: {
      branchId: activeBranches[0]?.id ?? GENERAL_BRANCH_VALUE,
      name: "",
      category: "consumible",
      unit: "unidad",
      currentStock: 0,
      minimumStock: 0,
      unitCost: undefined,
      supplier: "",
      description: "",
      isActive: true,
    },
  })
  const watchedsupplyFormIsActive = useWatch({ control: supplyForm.control, name: "isActive" })

  const movementForm = useForm<MovementFormData>({
    resolver: zodResolver(movementSchema),
    defaultValues: {
      supplyId: "",
      branchId: activeBranches[0]?.id ?? GENERAL_BRANCH_VALUE,
      type: "ingreso",
      quantity: 0,
      unitCost: undefined,
      notes: "",
      date: format(new Date(), "yyyy-MM-dd"),
    },
  })
  const watchedmovementFormType = useWatch({ control: movementForm.control, name: "type" })

  const sortedSupplies = useMemo(() => {
    let result = [...supplies]
    if (search.trim()) {
      const q = search.trim().toLowerCase()
      result = result.filter((supply) =>
        supply.name.toLowerCase().includes(q) ||
        (supply.supplier ?? "").toLowerCase().includes(q) ||
        (supply.description ?? "").toLowerCase().includes(q),
      )
    }
    if (categoryFilter !== "todas") {
      result = result.filter((supply) => supply.category === categoryFilter)
    }
    if (stockFilter === "bajo") {
      result = result.filter((supply) => supply.currentStock > 0 && supply.currentStock <= supply.minimumStock)
    } else if (stockFilter === "sin_stock") {
      result = result.filter((supply) => supply.currentStock <= 0)
    }
    return result.sort((a, b) => a.name.localeCompare(b.name))
  }, [categoryFilter, search, stockFilter, supplies])

  const recentMovements = useMemo(
    () =>
      [...supplyMovements]
        .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt))
        .slice(0, visibleMovements),
    [supplyMovements, visibleMovements],
  )

  const totalSupplies = supplies.filter((supply) => supply.isActive).length
  const lowStockSupplies = supplies.filter((supply) => supply.isActive && supply.currentStock > 0 && supply.currentStock <= supply.minimumStock).length
  const outOfStockSupplies = supplies.filter((supply) => supply.isActive && supply.currentStock <= 0).length

  const openCreateSupply = () => {
    setEditingSupply(null)
    supplyForm.reset({
      branchId: activeBranches[0]?.id ?? GENERAL_BRANCH_VALUE,
      name: "",
      category: "consumible",
      unit: "unidad",
      currentStock: 0,
      minimumStock: 0,
      unitCost: undefined,
      supplier: "",
      description: "",
      isActive: true,
    })
    setSupplyFormOpen(true)
  }

  const openEditSupply = (supply: Supply) => {
    setEditingSupply(supply)
    supplyForm.reset({
      branchId: supply.branchId ?? GENERAL_BRANCH_VALUE,
      name: supply.name,
      category: supply.category,
      unit: supply.unit,
      currentStock: supply.currentStock,
      minimumStock: supply.minimumStock,
      unitCost: supply.unitCost,
      supplier: supply.supplier ?? "",
      description: supply.description ?? "",
      isActive: supply.isActive,
    })
    setSupplyFormOpen(true)
  }

  const openSupplyMovement = (supply?: Supply) => {
    setMovementSupply(supply ?? null)
    movementForm.reset({
      supplyId: supply?.id ?? "",
      branchId: supply?.branchId ?? activeBranches[0]?.id ?? GENERAL_BRANCH_VALUE,
      type: "ingreso",
      quantity: 0,
      unitCost: supply?.unitCost,
      notes: "",
      date: format(new Date(), "yyyy-MM-dd"),
    })
    setMovementFormOpen(true)
  }

  const handleSaveSupply = async (data: SupplyFormData) => {
    const normalized = {
      ...data,
      branchId: data.branchId === GENERAL_BRANCH_VALUE ? undefined : data.branchId,
      unitCost: Number.isNaN(data.unitCost) ? undefined : data.unitCost,
      supplier: data.supplier?.trim() || undefined,
      description: data.description?.trim() || undefined,
    }

    if (editingSupply) {
      await updateSupply(editingSupply.id, normalized)
      toast.success("Insumo actualizado")
    } else {
      await addSupply(normalized)
      toast.success("Insumo creado")
    }

    setSupplyFormOpen(false)
  }

  const handleSaveMovement = async (data: MovementFormData) => {
    const selectedSupply = supplies.find((supply) => supply.id === data.supplyId)
    if (!selectedSupply) {
      toast.error("Selecciona un insumo válido")
      return
    }

    const previousStock = selectedSupply.currentStock
    let newStock = previousStock

    if (data.type === "ingreso") {
      newStock = previousStock + data.quantity
    } else if (data.type === "egreso") {
      if (data.quantity > previousStock) {
        toast.error("No puedes descontar más stock del disponible")
        return
      }
      newStock = previousStock - data.quantity
    } else {
      newStock = data.quantity
    }

    await addSupplyMovement({
      supplyId: data.supplyId,
      branchId: data.branchId === GENERAL_BRANCH_VALUE ? undefined : data.branchId,
      type: data.type,
      quantity: data.quantity,
      previousStock,
      newStock,
      unitCost: Number.isNaN(data.unitCost) ? undefined : data.unitCost,
      notes: data.notes?.trim() || undefined,
      date: data.date,
    })

    toast.success("Movimiento registrado")
    setMovementFormOpen(false)
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Insumos"
        description={`Control básico de stock para ${clinic.name}. Registra insumos y sus movimientos manuales.`}
      >
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => openSupplyMovement()}>
            <PackagePlus className="mr-2 h-4 w-4" />
            Movimiento
          </Button>
          <Button onClick={openCreateSupply}>
            <Boxes className="mr-2 h-4 w-4" />
            Nuevo insumo
          </Button>
        </div>
      </PageHeader>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card>
          <CardContent className="p-4">
            <p className="text-sm text-muted-foreground">Insumos activos</p>
            <p className="text-2xl font-bold">{totalSupplies}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-sm text-muted-foreground">Bajo stock</p>
            <p className="text-2xl font-bold text-amber-600">{lowStockSupplies}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-sm text-muted-foreground">Sin stock</p>
            <p className="text-2xl font-bold text-rose-600">{outOfStockSupplies}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-sm text-muted-foreground">Movimientos registrados</p>
            <p className="text-2xl font-bold">{supplyMovements.length}</p>
          </CardContent>
        </Card>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <SearchInput
          placeholder="Buscar por nombre, proveedor o descripción..."
          onSearch={setSearch}
          className="sm:max-w-xs"
        />
        <Select value={categoryFilter} onValueChange={setCategoryFilter}>
          <SelectTrigger className="w-[190px]">
            <SelectValue placeholder="Categoría" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="todas">Todas las categorías</SelectItem>
            {categoryOptions.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={stockFilter} onValueChange={setStockFilter}>
          <SelectTrigger className="w-[190px]">
            <SelectValue placeholder="Estado de stock" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="todos">Todo el stock</SelectItem>
            <SelectItem value="bajo">Bajo stock</SelectItem>
            <SelectItem value="sin_stock">Sin stock</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Catálogo de insumos</CardTitle>
          <CardDescription>Base principal de stock, mínimos y estado de cada insumo.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="rounded-lg border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Insumo</TableHead>
                  <TableHead>Categoría</TableHead>
                  <TableHead>Sucursal</TableHead>
                  <TableHead>Stock</TableHead>
                  <TableHead>Estado</TableHead>
                  <TableHead className="w-[150px] text-right">Acciones</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {sortedSupplies.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} className="text-center text-muted-foreground">
                      No hay insumos para mostrar.
                    </TableCell>
                  </TableRow>
                ) : sortedSupplies.slice(0, visibleSupplies).map((supply) => {
                  const status = getSupplyStatus(supply)
                  return (
                    <TableRow key={supply.id}>
                      <TableCell>
                        <div>
                          <p className="font-medium">{supply.name}</p>
                          <p className="text-xs text-muted-foreground">
                            {supply.supplier || "Sin proveedor"}{supply.unitCost ? ` · $${supply.unitCost}` : ""}
                          </p>
                        </div>
                      </TableCell>
                      <TableCell>{categoryOptions.find((option) => option.value === supply.category)?.label ?? supply.category}</TableCell>
                      <TableCell>{branches.find((branch) => branch.id === supply.branchId)?.name ?? "General"}</TableCell>
                      <TableCell>
                        <div className="text-sm">
                          <p className="font-medium">{supply.currentStock} {unitOptions.find((option) => option.value === supply.unit)?.label.toLowerCase()}</p>
                          <p className="text-xs text-muted-foreground">Mínimo: {supply.minimumStock}</p>
                        </div>
                      </TableCell>
                      <TableCell>
                        <Badge variant={status.tone}>{status.label}</Badge>
                      </TableCell>
                      <TableCell>
                        <div className="flex justify-end gap-1">
                          <Button size="icon" variant="ghost" onClick={() => openSupplyMovement(supply)}>
                            <PackagePlus className="h-4 w-4" />
                            <span className="sr-only">Registrar movimiento</span>
                          </Button>
                          <Button size="icon" variant="ghost" onClick={async () => await updateSupply(supply.id, { isActive: !supply.isActive })}>
                            {supply.isActive ? <ToggleRight className="h-4 w-4" /> : <ToggleLeft className="h-4 w-4" />}
                            <span className="sr-only">Cambiar estado</span>
                          </Button>
                          <Button size="icon" variant="ghost" onClick={() => openEditSupply(supply)}>
                            <Pencil className="h-4 w-4" />
                            <span className="sr-only">Editar insumo</span>
                          </Button>
                          <Button
                            size="icon"
                            variant="ghost"
                            className="text-destructive"
                            onClick={async () => {
                              await deleteSupply(supply.id)
                              toast.success("Insumo eliminado")
                            }}
                          >
                            <Trash2 className="h-4 w-4" />
                            <span className="sr-only">Eliminar insumo</span>
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          </div>
          {sortedSupplies.length > visibleSupplies ? (
            <div className="flex justify-center">
              <Button variant="outline" onClick={() => setVisibleSupplies((prev) => prev + PAGE_SIZE)}>
                Cargar 10 más
              </Button>
            </div>
          ) : null}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Movimientos recientes</CardTitle>
          <CardDescription>Ingresos, egresos y ajustes manuales de stock.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="rounded-lg border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Fecha</TableHead>
                  <TableHead>Insumo</TableHead>
                  <TableHead>Tipo</TableHead>
                  <TableHead>Detalle</TableHead>
                  <TableHead>Stock final</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {recentMovements.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} className="text-center text-muted-foreground">
                      Todavía no hay movimientos de insumos.
                    </TableCell>
                  </TableRow>
                ) : recentMovements.map((movement) => {
                  const supply = supplies.find((item) => item.id === movement.supplyId)
                  return (
                    <TableRow key={movement.id}>
                      <TableCell>{movement.date}</TableCell>
                      <TableCell>{supply?.name ?? "Insumo eliminado"}</TableCell>
                      <TableCell>
                        <Badge variant="outline">
                          {movementTypeOptions.find((option) => option.value === movement.type)?.label ?? movement.type}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <div className="text-sm">
                          <p>
                            {movement.type === "ajuste"
                              ? `Ajuste manual a ${movement.newStock}`
                              : `${movement.quantity} ${supply ? unitOptions.find((option) => option.value === supply.unit)?.label.toLowerCase() : ""}`}
                          </p>
                          {movement.notes ? <p className="text-xs text-muted-foreground">{movement.notes}</p> : null}
                        </div>
                      </TableCell>
                      <TableCell className="font-medium">{movement.newStock}</TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          </div>
          {supplyMovements.length > recentMovements.length ? (
            <div className="flex justify-center">
              <Button variant="outline" onClick={() => setVisibleMovements((prev) => prev + PAGE_SIZE)}>
                Cargar 10 más
              </Button>
            </div>
          ) : null}
        </CardContent>
      </Card>

      <Dialog open={supplyFormOpen} onOpenChange={setSupplyFormOpen}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{editingSupply ? "Editar insumo" : "Nuevo insumo"}</DialogTitle>
          </DialogHeader>
          <Form {...supplyForm}>
            <AsyncForm onSubmit={supplyForm.handleSubmit(handleSaveSupply)} className="grid gap-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <FormField
                  control={supplyForm.control}
                  name="branchId"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Sucursal</FormLabel>
                      <Select onValueChange={field.onChange} value={field.value}>
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue placeholder="General" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          <SelectItem value={GENERAL_BRANCH_VALUE}>General</SelectItem>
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
                  control={supplyForm.control}
                  name="name"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Nombre</FormLabel>
                      <FormControl>
                        <Input placeholder="Ej: Guantes de nitrilo" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={supplyForm.control}
                  name="category"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Categoría</FormLabel>
                      <Select onValueChange={field.onChange} value={field.value}>
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue placeholder="Seleccionar categoría" />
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
                  control={supplyForm.control}
                  name="unit"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Unidad</FormLabel>
                      <Select onValueChange={field.onChange} value={field.value}>
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue placeholder="Seleccionar unidad" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          {unitOptions.map((option) => (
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
                  control={supplyForm.control}
                  name="currentStock"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Stock actual</FormLabel>
                      <FormControl>
                        <Input type="number" min={0} step="0.01" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={supplyForm.control}
                  name="minimumStock"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Stock mínimo</FormLabel>
                      <FormControl>
                        <Input type="number" min={0} step="0.01" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={supplyForm.control}
                  name="unitCost"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Costo unitario</FormLabel>
                      <FormControl>
                        <Input type="number" min={0} step="0.01" value={field.value ?? ""} onChange={field.onChange} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={supplyForm.control}
                  name="supplier"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Proveedor</FormLabel>
                      <FormControl>
                        <Input placeholder="Opcional" {...field} value={field.value ?? ""} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
              <FormField
                control={supplyForm.control}
                name="description"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Descripción</FormLabel>
                    <FormControl>
                      <Textarea rows={3} placeholder="Notas, uso o presentación del insumo." {...field} value={field.value ?? ""} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <div className="flex items-center gap-3">
                <Label htmlFor="supply-active">Activo</Label>
                <input
                  id="supply-active"
                  type="checkbox"
                  checked={watchedsupplyFormIsActive}
                  onChange={(event) => supplyForm.setValue("isActive", event.target.checked)}
                />
              </div>
              <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" onClick={() => setSupplyFormOpen(false)}>
                  Cancelar
                </Button>
                <Button type="submit">
                  {editingSupply ? "Guardar cambios" : "Crear insumo"}
                </Button>
              </div>
            </AsyncForm>
          </Form>
        </DialogContent>
      </Dialog>

      <Dialog open={movementFormOpen} onOpenChange={setMovementFormOpen}>
        <DialogContent className="sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>{movementSupply ? `Movimiento: ${movementSupply.name}` : "Registrar movimiento"}</DialogTitle>
          </DialogHeader>
          <Form {...movementForm}>
            <AsyncForm onSubmit={movementForm.handleSubmit(handleSaveMovement)} className="grid gap-4">
              <FormField
                control={movementForm.control}
                name="supplyId"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Insumo</FormLabel>
                    <Select onValueChange={field.onChange} value={field.value}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="Seleccionar insumo" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {supplies.filter((supply) => supply.isActive).map((supply) => (
                          <SelectItem key={supply.id} value={supply.id}>
                            {supply.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <div className="grid gap-4 sm:grid-cols-2">
                <FormField
                  control={movementForm.control}
                  name="branchId"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Sucursal</FormLabel>
                      <Select onValueChange={field.onChange} value={field.value}>
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue placeholder="General" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          <SelectItem value={GENERAL_BRANCH_VALUE}>General</SelectItem>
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
                  control={movementForm.control}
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
                  control={movementForm.control}
                  name="type"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Tipo</FormLabel>
                      <Select onValueChange={field.onChange} value={field.value}>
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue placeholder="Seleccionar tipo" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          {movementTypeOptions.map((option) => (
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
                  control={movementForm.control}
                  name="quantity"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{watchedmovementFormType === "ajuste" ? "Nuevo stock" : "Cantidad"}</FormLabel>
                      <FormControl>
                        <Input type="number" min={0} step="0.01" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={movementForm.control}
                  name="unitCost"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Costo unitario</FormLabel>
                      <FormControl>
                        <Input type="number" min={0} step="0.01" value={field.value ?? ""} onChange={field.onChange} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
              <FormField
                control={movementForm.control}
                name="notes"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Notas</FormLabel>
                    <FormControl>
                      <Textarea rows={3} placeholder="Motivo del movimiento o detalle adicional." {...field} value={field.value ?? ""} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" onClick={() => setMovementFormOpen(false)}>
                  Cancelar
                </Button>
                <Button type="submit">Guardar movimiento</Button>
              </div>
            </AsyncForm>
          </Form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
