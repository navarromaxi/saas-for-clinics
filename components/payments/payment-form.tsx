"use client"

import { useEffect, useMemo, useState } from "react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { z } from "zod"
import { isAfter, isValid, parseISO, startOfDay } from "date-fns"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { useClinic } from "@/lib/store"
import { format } from "date-fns"
import { toast } from "sonner"
import type { Payment } from "@/lib/types"

const cardBrandsFromGym = [
  "VISA",
  "OCA",
  "MASTER",
  "CABAL",
  "AMEX",
  "TARJETA D",
  "MERCADO PAGO",
] as const

const paymentMethodOptions = [
  { value: "efectivo", label: "Efectivo" },
  { value: "transferencia", label: "Transferencia" },
  { value: "seguro", label: "Seguro" },
  { value: "tarjeta_debito", label: "Tarjeta de Debito" },
  { value: "tarjeta_credito", label: "Tarjeta de Credito" },
] as const

const paymentSchema = z.object({
  paymentKind: z.enum(["individual", "cuponera"], {
    required_error: "Seleccione el tipo de cobro",
  }),
  branchId: z.string().min(1, "Seleccione una sucursal"),
  patientId: z.string().min(1, "Seleccione un paciente"),
  sessionId: z.string().optional().transform((value) => (value && value !== "none" ? value : undefined)),
  amount: z.coerce.number().positive("El monto debe ser mayor a 0"),
  accountName: z.string().optional(),
  packageSessionsTotal: z.coerce.number().optional(),
  method: z.enum(["efectivo", "transferencia", "seguro", "tarjeta_debito", "tarjeta_credito"], {
    required_error: "Seleccione un metodo de pago",
  }),
  cardBrand: z.string().optional(),
  status: z.enum(["pendiente", "pagado", "anulado"], {
    required_error: "Seleccione un estado",
  }),
  date: z.string().min(1, "Ingrese la fecha"),
  description: z.string().optional(),
}).superRefine((data, ctx) => {
  const date = parseISO(data.date)
  if (!isValid(date)) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["date"],
      message: "La fecha ingresada no es valida",
    })
    return
  }

  if (isAfter(startOfDay(date), startOfDay(new Date()))) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["date"],
      message: "La fecha de pago no puede ser futura",
    })
  }

  if (data.method.startsWith("tarjeta_") && !data.cardBrand) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["cardBrand"],
      message: "Seleccione la marca de tarjeta",
    })
  }

  if (data.paymentKind === "cuponera") {
    if (!data.packageSessionsTotal || data.packageSessionsTotal < 2) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["packageSessionsTotal"],
        message: "La cuponera debe tener al menos 2 sesiones",
      })
    }
  }
})

type PaymentFormData = z.infer<typeof paymentSchema>
type PaymentFormSubmitData = Omit<PaymentFormData, "method" | "cardType" | "cardBrand"> & {
  method: Payment["method"]
  paymentKind: Payment["paymentKind"]
  cardType?: Payment["cardType"]
  cardBrand?: string
  packageSessionsTotal?: number
  linkedSessionIds?: string[]
}

interface PaymentFormProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onSubmit: (data: PaymentFormSubmitData) => void
}

export function PaymentForm({ open, onOpenChange, onSubmit }: PaymentFormProps) {
  const { patients, sessions, branches } = useClinic()
  const activeBranches = branches.filter((branch) => branch.isActive)
  const [patientSearch, setPatientSearch] = useState("")

  const form = useForm<PaymentFormData>({
    resolver: zodResolver(paymentSchema),
    defaultValues: {
      patientId: "",
      paymentKind: "individual",
      branchId: activeBranches[0]?.id ?? "",
      sessionId: "",
      amount: 15000,
      accountName: "",
      packageSessionsTotal: undefined,
      method: "efectivo",
      cardBrand: undefined,
      status: "pagado",
      date: format(new Date(), "yyyy-MM-dd"),
      description: "",
    },
  })

  const selectedPatientId = form.watch("patientId")
  const selectedBranchId = form.watch("branchId")
  const paymentKind = form.watch("paymentKind")
  const selectedMethod = form.watch("method")
  const selectedMethodIsCard = selectedMethod.startsWith("tarjeta_")

  useEffect(() => {
    if (!selectedBranchId && activeBranches[0]) {
      form.setValue("branchId", activeBranches[0].id, { shouldDirty: false, shouldValidate: false })
    }
  }, [activeBranches, form, selectedBranchId])

  useEffect(() => {
    if (selectedMethodIsCard) return
    form.setValue("cardBrand", undefined, { shouldDirty: true, shouldValidate: false })
  }, [form, selectedMethodIsCard])
  const filteredPatients = useMemo(() => {
    if (!patientSearch.trim()) return patients
    const q = patientSearch.toLowerCase()
    return patients.filter((patient) =>
      `${patient.firstName} ${patient.lastName}`.toLowerCase().includes(q) ||
      patient.cedula.toLowerCase().includes(q),
    )
  }, [patientSearch, patients])

  const patientSessions = selectedPatientId
    ? sessions.filter((s) => s.patientId === selectedPatientId)
    : []

  const handleSubmit = (data: PaymentFormData) => {
    const cardType = data.method === "tarjeta_credito" ? "credito" : data.method === "tarjeta_debito" ? "debito" : undefined
    const normalizedMethod: Payment["method"] =
      cardType
        ? "tarjeta"
        : data.method === "efectivo" || data.method === "transferencia" || data.method === "seguro"
          ? data.method
          : "tarjeta"
    const submitData: PaymentFormSubmitData = {
      ...data,
      method: normalizedMethod,
      paymentKind: data.paymentKind,
      cardType,
      cardBrand: cardType ? data.cardBrand : undefined,
      sessionId: data.paymentKind === "cuponera" ? undefined : data.sessionId,
      accountName: data.paymentKind === "cuponera" ? (data.accountName || "") : undefined,
      packageSessionsTotal: data.paymentKind === "cuponera" ? data.packageSessionsTotal : undefined,
      linkedSessionIds: data.paymentKind === "cuponera" ? [] : undefined,
    }
    onSubmit(submitData)
    form.reset()
    setPatientSearch("")
    onOpenChange(false)
  }

  const handleError = () => {
    toast.error("Corrige los datos del pago antes de guardar")
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[500px]">
        <DialogHeader>
          <DialogTitle>Registrar pago</DialogTitle>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(handleSubmit, handleError)} className="flex flex-col gap-4">
            <FormField
              control={form.control}
              name="paymentKind"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Tipo de cobro</FormLabel>
                  <Select onValueChange={field.onChange} value={field.value}>
                    <FormControl>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      <SelectItem value="individual">Pago individual</SelectItem>
                      <SelectItem value="cuponera">Cuponera</SelectItem>
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />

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
              name="patientId"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Paciente</FormLabel>
                  <Input
                    value={patientSearch}
                    onChange={(event) => setPatientSearch(event.target.value)}
                    placeholder="Buscar paciente por nombre o cedula"
                    className="mb-2"
                  />
                  <Select onValueChange={field.onChange} value={field.value}>
                    <FormControl>
                      <SelectTrigger>
                        <SelectValue placeholder="Seleccionar paciente" />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {filteredPatients.map((p) => (
                        <SelectItem key={p.id} value={p.id}>
                          {p.firstName} {p.lastName} - {p.cedula}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />

            {paymentKind === "cuponera" ? (
              <div className="grid grid-cols-1 gap-4">
                <FormField
                  control={form.control}
                  name="accountName"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Cuenta / institucion (opcional)</FormLabel>
                      <FormControl>
                        <Input
                          placeholder="Ej: Penarol, Convenio empresa X, Familia Suarez"
                          value={field.value ?? ""}
                          onChange={field.onChange}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="packageSessionsTotal"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Sesiones incluidas</FormLabel>
                      <FormControl>
                        <Input type="number" min={2} step={1} value={field.value ?? ""} onChange={field.onChange} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
            ) : patientSessions.length > 0 ? (
              <FormField
                control={form.control}
                name="sessionId"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Sesion asociada (opcional)</FormLabel>
                    <Select onValueChange={field.onChange} value={field.value || "none"}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="Sin sesion asociada" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value="none">Sin sesion asociada</SelectItem>
                        {patientSessions.map((s) => (
                          <SelectItem key={s.id} value={s.id}>
                            {s.date} - {s.type}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
            ) : null}

            <div className="grid grid-cols-2 gap-4">
              <FormField
                control={form.control}
                name="amount"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Monto ($)</FormLabel>
                    <FormControl>
                      <Input type="number" min={0} step={100} {...field} />
                    </FormControl>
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
            </div>

            <div className="grid grid-cols-2 gap-4">
              <FormField
                control={form.control}
                name="method"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Metodo de pago</FormLabel>
                    <Select onValueChange={field.onChange} value={field.value}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {paymentMethodOptions.map((option) => (
                          <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="status"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Estado</FormLabel>
                    <Select onValueChange={field.onChange} value={field.value}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value="pagado">Pagado</SelectItem>
                        <SelectItem value="pendiente">Pendiente</SelectItem>
                        <SelectItem value="anulado">Anulado</SelectItem>
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            {selectedMethodIsCard && (
              <div className="grid grid-cols-1 gap-4">
                <FormField
                  control={form.control}
                  name="cardBrand"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Marca de tarjeta</FormLabel>
                      <Select onValueChange={field.onChange} value={field.value}>
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue placeholder="Seleccionar tarjeta" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          {cardBrandsFromGym.map((brand) => (
                            <SelectItem key={brand} value={brand}>{brand}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
            )}

            <FormField
              control={form.control}
              name="description"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Descripcion (opcional)</FormLabel>
                  <FormControl>
                    <Textarea rows={2} placeholder="Ej: Sesion de tratamiento - Nombre del paciente" value={field.value ?? ""} onChange={field.onChange} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={form.formState.isSubmitting}>
                Cancelar
              </Button>
              <Button type="submit" disabled={form.formState.isSubmitting}>
                {form.formState.isSubmitting ? "Guardando..." : "Registrar pago"}
              </Button>
            </div>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  )
}
