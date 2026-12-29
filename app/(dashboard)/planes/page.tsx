"use client"

import { useResettableState } from "@/hooks/use-resettable-state"

import { AsyncForm } from "@/components/shared/async-form"
import { useMemo, useState } from "react"
import { z } from "zod"
import { zodResolver } from "@hookform/resolvers/zod"
import { useForm, useWatch } from "react-hook-form"
import { Pencil, Plus, Trash2 } from "lucide-react"
import { toast } from "sonner"
import { useClinic } from "@/lib/store"
import type { BillingPlan, BillingPlanType } from "@/lib/types"
import { PageHeader } from "@/components/shared/page-header"
import { SearchInput } from "@/components/shared/search-input"
import { Button } from "@/components/shared/async-button"
import { Card, CardContent } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Badge } from "@/components/ui/badge"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Checkbox } from "@/components/ui/checkbox"
import { getClinicModuleLabel } from "@/lib/clinic-specialties"
import { DENTAL_TREATMENT_SCOPE_OPTIONS, getDentalScopeLabel } from "@/lib/dental-plan-catalog"

const PAGE_SIZE = 10

const planTypeOptions: Array<{ value: BillingPlanType; label: string }> = [
  { value: "sesion_individual", label: "Sesion individual" },
  { value: "cuponera", label: "Cuponera" },
  { value: "evaluacion", label: "Evaluacion" },
  { value: "control", label: "Control" },
  { value: "otro", label: "Otro" },
]

const planSchema = z.object({
  name: z.string().min(3, "Ingrese un nombre"),
  planType: z.enum(["sesion_individual", "cuponera", "evaluacion", "control", "otro"]),
  price: z.coerce.number().positive("El precio debe ser mayor a 0"),
  sessionCount: z.union([z.coerce.number().int().positive(), z.nan()]).optional(),
  description: z.string().optional(),
  dentalCategory: z.string().optional(),
  dentalScope: z.enum(["pieza", "cuadrante", "arcada", "general"]).optional(),
  dentalRequiresTooth: z.boolean(),
  isActive: z.boolean(),
}).superRefine((value, ctx) => {
  if (value.planType === "cuponera") {
    const sessionCount = Number(value.sessionCount)
    if (!Number.isFinite(sessionCount) || sessionCount < 2) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["sessionCount"],
        message: "La cuponera debe tener al menos 2 sesiones",
      })
    }
  }
})

type BillingPlanFormData = z.infer<typeof planSchema>

export default function PlanesPage() {
  const { clinic, billingPlans, addBillingPlan, updateBillingPlan, deleteBillingPlan } = useClinic()
  const isDental = clinic.clinicType === "dental"
  const moduleTitle = getClinicModuleLabel(clinic.clinicType, "plans")
  const [search, setSearch] = useState("")
  const [statusFilter, setStatusFilter] = useState("todos")
  const [visibleCount, setVisibleCount] = useResettableState(JSON.stringify([search, statusFilter]), PAGE_SIZE)
  const [formOpen, setFormOpen] = useState(false)
  const [editingPlan, setEditingPlan] = useState<BillingPlan | null>(null)
  const [bulkEditOpen, setBulkEditOpen] = useState(false)
  const [bulkSearch, setBulkSearch] = useState("")
  const [bulkPriceDrafts, setBulkPriceDrafts] = useState<Record<string, string>>({})

  const form = useForm<BillingPlanFormData>({
    resolver: zodResolver(planSchema),
    defaultValues: {
      name: "",
      planType: "sesion_individual",
      price: 0,
      sessionCount: undefined,
      description: "",
      dentalCategory: "",
      dentalScope: "general",
      dentalRequiresTooth: false,
      isActive: true,
    },
  })
  const watchedformPlanType = useWatch({ control: form.control, name: "planType" })

  const currentPlanType = watchedformPlanType
  const typeOptions = isDental
    ? [
        { value: "sesion_individual", label: "Tratamiento individual" },
        { value: "cuponera", label: "Paquete" },
        { value: "evaluacion", label: "Evaluacion inicial" },
        { value: "control", label: "Control" },
        { value: "otro", label: "Otro" },
      ]
    : planTypeOptions

  const filteredPlans = useMemo(() => {
    let result = [...billingPlans]
    if (search.trim()) {
      const q = search.toLowerCase()
      result = result.filter((plan) =>
        plan.name.toLowerCase().includes(q) ||
        (plan.description || "").toLowerCase().includes(q),
      )
    }
    if (statusFilter === "activos") result = result.filter((plan) => plan.isActive)
    if (statusFilter === "inactivos") result = result.filter((plan) => !plan.isActive)
    return result.sort((a, b) => Number(b.isActive) - Number(a.isActive) || a.name.localeCompare(b.name))
  }, [billingPlans, search, statusFilter])

  const visiblePlans = filteredPlans.slice(0, visibleCount)



  const stats = useMemo(() => ({
    total: billingPlans.length,
    active: billingPlans.filter((plan) => plan.isActive).length,
    cuponeras: billingPlans.filter((plan) => plan.planType === "cuponera" && plan.isActive).length,
  }), [billingPlans])

  const filteredBulkPlans = useMemo(() => {
    const query = bulkSearch.trim().toLowerCase()
    const source = [...billingPlans].sort((a, b) => a.name.localeCompare(b.name))
    if (!query) return source
    return source.filter((plan) =>
      plan.name.toLowerCase().includes(query) ||
      (plan.dentalCategory || "").toLowerCase().includes(query) ||
      (plan.description || "").toLowerCase().includes(query),
    )
  }, [billingPlans, bulkSearch])

  const openCreate = () => {
    setEditingPlan(null)
    form.reset({
      name: "",
      planType: "sesion_individual",
      price: 0,
      sessionCount: undefined,
      description: "",
      dentalCategory: "",
      dentalScope: "general",
      dentalRequiresTooth: false,
      isActive: true,
    })
    setFormOpen(true)
  }

  const openBulkEdit = () => {
    setBulkSearch("")
    setBulkPriceDrafts(
      Object.fromEntries(billingPlans.map((plan) => [plan.id, String(plan.price)])),
    )
    setBulkEditOpen(true)
  }

  const openEdit = (plan: BillingPlan) => {
    setEditingPlan(plan)
    form.reset({
      name: plan.name,
      planType: plan.planType,
      price: plan.price,
      sessionCount: plan.sessionCount,
      description: plan.description || "",
      dentalCategory: plan.dentalCategory || "",
      dentalScope: plan.dentalScope || "general",
      dentalRequiresTooth: Boolean(plan.dentalRequiresTooth),
      isActive: plan.isActive,
    })
    setFormOpen(true)
  }

  const handleSubmit = async (data: BillingPlanFormData) => {
    const payload = {
      name: data.name,
      planType: data.planType,
      price: data.price,
      sessionCount: data.planType === "cuponera" ? Number(data.sessionCount) : undefined,
      description: data.description || "",
      dentalCategory: isDental ? (data.dentalCategory || "") : undefined,
      dentalScope: isDental ? (data.dentalScope || "general") : undefined,
      dentalRequiresTooth: isDental ? data.dentalRequiresTooth : undefined,
      isActive: data.isActive,
    }

    if (editingPlan) {
      await updateBillingPlan(editingPlan.id, payload)
      toast.success(isDental ? "Tratamiento actualizado" : "Plan actualizado")
    } else {
      await addBillingPlan(payload)
      toast.success(isDental ? "Tratamiento creado" : "Plan creado")
    }
    setFormOpen(false)
  }

  const handleSaveBulkPrices = async () => {
    let updatedCount = 0

    for (const plan of billingPlans) {
      const nextRaw = bulkPriceDrafts[plan.id]
      if (nextRaw === undefined) continue
      const nextPrice = Number(nextRaw)
      if (!Number.isFinite(nextPrice) || nextPrice <= 0 || nextPrice === plan.price) continue
      await updateBillingPlan(plan.id, { price: nextPrice })
      updatedCount += 1
    }

    if (updatedCount === 0) {
      toast.message("No hay cambios de precios para guardar")
      return
    }

    toast.success(`Se actualizaron ${updatedCount} precio(s)`)
    setBulkEditOpen(false)
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={moduleTitle}
        description={
          isDental
            ? "Catalogo base de tratamientos, controles y aranceles de la clínica dental."
            : "Arancelario de la clinica para sesiones, evaluaciones y cuponeras."
        }
      >
        <Button onClick={openCreate}>
          <Plus className="mr-2 h-4 w-4" />
          {isDental ? "Nuevo tratamiento" : "Nuevo plan"}
        </Button>
      </PageHeader>

      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <CardContent className="p-4">
            <p className="text-sm text-muted-foreground">{isDental ? "Tratamientos configurados" : "Planes configurados"}</p>
            <p className="text-2xl font-bold">{stats.total}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-sm text-muted-foreground">{isDental ? "Tratamientos activos" : "Planes activos"}</p>
            <p className="text-2xl font-bold text-emerald-600">{stats.active}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-sm text-muted-foreground">{isDental ? "Paquetes activos" : "Cuponeras activas"}</p>
            <p className="text-2xl font-bold text-primary">{stats.cuponeras}</p>
          </CardContent>
        </Card>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <SearchInput
          placeholder={isDental ? "Buscar tratamiento por nombre o descripcion..." : "Buscar plan por nombre o descripcion..."}
          onSearch={setSearch}
          className="sm:max-w-xs"
        />
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="w-[180px]">
            <SelectValue placeholder="Estado" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="todos">Todos</SelectItem>
            <SelectItem value="activos">Activos</SelectItem>
            <SelectItem value="inactivos">Inactivos</SelectItem>
          </SelectContent>
        </Select>
        {isDental ? (
          <div className="sm:ml-auto">
            <Button variant="outline" onClick={openBulkEdit}>
              <Pencil className="mr-2 h-4 w-4" />
              Editar precios generales
            </Button>
          </div>
        ) : null}
      </div>

      <div className="rounded-lg border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Plan</TableHead>
              <TableHead>Tipo</TableHead>
              {isDental ? <TableHead>Aplicacion</TableHead> : null}
              <TableHead className="text-right">Precio</TableHead>
              <TableHead className="text-center">Sesiones</TableHead>
              <TableHead>Estado</TableHead>
              <TableHead className="w-[120px] text-right">Acciones</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filteredPlans.length === 0 ? (
              <TableRow>
                <TableCell colSpan={isDental ? 7 : 6} className="text-center text-muted-foreground">
                  {isDental ? "No hay tratamientos para mostrar." : "No hay planes para mostrar."}
                </TableCell>
              </TableRow>
            ) : visiblePlans.map((plan) => (
              <TableRow key={plan.id}>
                <TableCell>
                  <p className="font-medium">{plan.name}</p>
                  {plan.description ? <p className="text-xs text-muted-foreground">{plan.description}</p> : null}
                  {isDental && plan.dentalCategory ? <p className="text-xs text-muted-foreground">Categoria: {plan.dentalCategory}</p> : null}
                </TableCell>
                <TableCell>
                  <Badge variant="outline">
                    {typeOptions.find((option) => option.value === plan.planType)?.label || plan.planType}
                  </Badge>
                </TableCell>
                {isDental ? (
                  <TableCell>
                    <div className="flex flex-wrap gap-2">
                      <Badge variant="outline">{getDentalScopeLabel(plan.dentalScope)}</Badge>
                      {plan.dentalRequiresTooth ? <Badge variant="secondary">Con pieza</Badge> : null}
                    </div>
                  </TableCell>
                ) : null}
                <TableCell className="text-right font-semibold tabular-nums">
                  ${plan.price.toLocaleString("es-AR")}
                </TableCell>
                <TableCell className="text-center">{plan.sessionCount ?? "-"}</TableCell>
                <TableCell>
                  <Badge variant={plan.isActive ? "secondary" : "outline"}>
                    {plan.isActive ? "Activo" : "Inactivo"}
                  </Badge>
                </TableCell>
                <TableCell>
                  <div className="flex justify-end gap-1">
                    <Button size="icon" variant="ghost" onClick={() => openEdit(plan)}>
                      <Pencil className="h-4 w-4" />
                      <span className="sr-only">{isDental ? "Editar tratamiento" : "Editar plan"}</span>
                    </Button>
                    <Button
                      size="icon"
                      variant="ghost"
                      className="text-destructive"
                      onClick={async () => {
                        await deleteBillingPlan(plan.id)
                        toast.success(isDental ? "Tratamiento eliminado" : "Plan eliminado")
                      }}
                    >
                      <Trash2 className="h-4 w-4" />
                      <span className="sr-only">{isDental ? "Eliminar tratamiento" : "Eliminar plan"}</span>
                    </Button>
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      {filteredPlans.length > visiblePlans.length && (
        <div className="flex justify-center">
          <Button variant="outline" onClick={() => setVisibleCount((prev) => prev + PAGE_SIZE)}>
            Cargar 10 mas
          </Button>
        </div>
      )}

      <Dialog open={formOpen} onOpenChange={setFormOpen}>
          <DialogContent className="sm:max-w-[520px]">
            <DialogHeader>
              <DialogTitle>
                {editingPlan ? (isDental ? "Editar tratamiento" : "Editar plan") : (isDental ? "Nuevo tratamiento" : "Nuevo plan")}
              </DialogTitle>
              <DialogDescription>
                {isDental
                  ? "Define tratamientos, controles y aranceles base para reutilizarlos en cobros y futuras funciones odontológicas."
                  : "Define el arancel base de la clinica. Mas adelante podremos reutilizarlo en cobros y cuponeras."}
              </DialogDescription>
            </DialogHeader>

          <Form {...form}>
            <AsyncForm className="space-y-4" onSubmit={form.handleSubmit(handleSubmit)}>
              <FormField
                control={form.control}
                name="name"
                render={({ field }) => (
                    <FormItem>
                      <FormLabel>Nombre</FormLabel>
                      <FormControl>
                        <Input
                          placeholder={isDental ? "Ej: Endodoncia premolar" : "Ej: Cuponera 10 sesiones"}
                          {...field}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                )}
              />

              <div className="grid gap-4 sm:grid-cols-2">
                <FormField
                  control={form.control}
                  name="planType"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Tipo</FormLabel>
                      <Select value={field.value} onValueChange={field.onChange}>
                        <FormControl>
                          <SelectTrigger>
                        <SelectValue placeholder={isDental ? "Tipo de tratamiento" : "Tipo de plan"} />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          {typeOptions.map((option) => (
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
                  name="price"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Precio</FormLabel>
                      <FormControl>
                        <Input type="number" min="0" step="0.01" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>

              {currentPlanType === "cuponera" && (
                <FormField
                  control={form.control}
                  name="sessionCount"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Sesiones incluidas</FormLabel>
                      <FormControl>
                        <Input
                          type="number"
                          min="2"
                          step="1"
                          value={field.value ?? ""}
                          onChange={(event) => field.onChange(event.target.value === "" ? undefined : Number(event.target.value))}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              )}

              <FormField
                control={form.control}
                name="description"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Descripcion</FormLabel>
                    <FormControl>
                      <Textarea
                        rows={3}
                        placeholder={isDental ? "Notas internas o aclaraciones del tratamiento..." : "Notas internas o aclaraciones del plan..."}
                        {...field}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              {isDental ? (
                <div className="grid gap-4 sm:grid-cols-2">
                  <FormField
                    control={form.control}
                    name="dentalCategory"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Categoria dental</FormLabel>
                        <FormControl>
                          <Input placeholder="Ej: Operatoria, Endodoncia, Implantes" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="dentalScope"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Aplicacion clinica</FormLabel>
                        <Select value={field.value} onValueChange={field.onChange}>
                          <FormControl>
                            <SelectTrigger>
                              <SelectValue placeholder="Alcance del tratamiento" />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            {DENTAL_TREATMENT_SCOPE_OPTIONS.map((option) => (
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
                    name="dentalRequiresTooth"
                    render={({ field }) => (
                      <FormItem className="sm:col-span-2 rounded-lg border p-3">
                        <div className="flex items-center gap-3">
                          <Checkbox checked={field.value} onCheckedChange={(checked) => field.onChange(Boolean(checked))} />
                          <div>
                            <FormLabel>Requiere pieza dental</FormLabel>
                            <p className="text-sm text-muted-foreground">
                              Activalo cuando el tratamiento normalmente necesita indicar una pieza concreta.
                            </p>
                          </div>
                        </div>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>
              ) : null}

              <FormField
                control={form.control}
                name="isActive"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Estado</FormLabel>
                    <Select value={field.value ? "activo" : "inactivo"} onValueChange={(value) => field.onChange(value === "activo")}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="Estado del plan" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value="activo">Activo</SelectItem>
                        <SelectItem value="inactivo">Inactivo</SelectItem>
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" onClick={() => setFormOpen(false)}>
                  Cancelar
                </Button>
                <Button type="submit">
                  {editingPlan ? "Guardar cambios" : isDental ? "Crear tratamiento" : "Crear plan"}
                </Button>
              </div>
            </AsyncForm>
          </Form>
        </DialogContent>
      </Dialog>

      <Dialog open={bulkEditOpen} onOpenChange={setBulkEditOpen}>
        <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>Editar precios generales</DialogTitle>
            <DialogDescription>
              Ajusta rápidamente los valores base del catálogo dental sin entrar uno por uno.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <SearchInput
              placeholder="Buscar tratamiento por nombre, categoría o descripción..."
              onSearch={setBulkSearch}
              className="sm:max-w-md"
            />

            <div className="rounded-lg border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Tratamiento</TableHead>
                    <TableHead>Aplicación</TableHead>
                    <TableHead className="w-[180px] text-right">Precio base</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredBulkPlans.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={3} className="text-center text-muted-foreground">
                        No hay tratamientos para esa búsqueda.
                      </TableCell>
                    </TableRow>
                  ) : (
                    filteredBulkPlans.map((plan) => (
                      <TableRow key={plan.id}>
                        <TableCell>
                          <p className="font-medium">{plan.name}</p>
                          {plan.dentalCategory ? (
                            <p className="text-xs text-muted-foreground">Categoría: {plan.dentalCategory}</p>
                          ) : null}
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline">{getDentalScopeLabel(plan.dentalScope)}</Badge>
                        </TableCell>
                        <TableCell className="text-right">
                          <Input
                            type="number"
                            min="0.01"
                            step="0.01"
                            className="ml-auto max-w-[150px] text-right"
                            value={bulkPriceDrafts[plan.id] ?? String(plan.price)}
                            onChange={(event) =>
                              setBulkPriceDrafts((prev) => ({
                                ...prev,
                                [plan.id]: event.target.value,
                              }))
                            }
                          />
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>

            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setBulkEditOpen(false)}>
                Cancelar
              </Button>
              <Button type="button" onClick={handleSaveBulkPrices}>
                Guardar precios
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
