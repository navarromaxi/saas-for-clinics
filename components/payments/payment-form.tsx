"use client"

import { useEffect, useMemo, useState, type ChangeEvent } from "react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { z } from "zod"
import { isValid, parseISO } from "date-fns"
import { Paperclip, X } from "lucide-react"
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
import { Checkbox } from "@/components/ui/checkbox"
import { useClinic } from "@/lib/store"
import { format } from "date-fns"
import { toast } from "sonner"
import type { Attachment, Payment } from "@/lib/types"
import { filesToAttachments } from "@/lib/attachments"
import { isSupabaseConfigured } from "@/lib/supabase/client"
import { deleteDocumentFromStorage, uploadFilesToStorage } from "@/lib/supabase/storage"
import { buildDentalPaymentDescription } from "@/lib/dental-treatment-payments"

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
  { value: "tarjeta_debito", label: "Tarjeta de Débito" },
  { value: "tarjeta_credito", label: "Tarjeta de Crédito" },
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
    required_error: "Seleccione un método de pago",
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
  dentalTreatmentIds?: string[]
  attachments?: Attachment[]
}

interface PaymentFormProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  paymentToEdit?: Payment | null
  onSubmit: (data: PaymentFormSubmitData) => void
}

function mapPaymentMethodToFormMethod(payment?: Payment): PaymentFormData["method"] {
  if (!payment) return "efectivo"
  if (payment.method === "tarjeta") {
    return payment.cardType === "debito" ? "tarjeta_debito" : "tarjeta_credito"
  }
  if (payment.method === "efectivo" || payment.method === "transferencia" || payment.method === "seguro") {
    return payment.method
  }
  return "efectivo"
}

function getDefaultValues(activeBranchId?: string, paymentToEdit?: Payment | null): PaymentFormData {
  if (!paymentToEdit) {
    return {
      patientId: "",
      paymentKind: "individual",
      branchId: activeBranchId ?? "",
      sessionId: "",
      amount: 15000,
      accountName: "",
      packageSessionsTotal: undefined,
      method: "efectivo",
      cardBrand: undefined,
      status: "pagado",
      date: format(new Date(), "yyyy-MM-dd"),
      description: "",
    }
  }

  return {
    patientId: paymentToEdit.patientId,
    paymentKind: paymentToEdit.paymentKind ?? "individual",
    branchId: paymentToEdit.branchId ?? activeBranchId ?? "",
    sessionId: paymentToEdit.sessionId ?? "",
    amount: paymentToEdit.amount,
    accountName: paymentToEdit.accountName ?? "",
    packageSessionsTotal: paymentToEdit.packageSessionsTotal,
    method: mapPaymentMethodToFormMethod(paymentToEdit),
    cardBrand: paymentToEdit.cardBrand,
    status: paymentToEdit.status,
    date: paymentToEdit.date,
    description: paymentToEdit.description ?? "",
  }
}

export function PaymentForm({ open, onOpenChange, paymentToEdit, onSubmit }: PaymentFormProps) {
  const { clinic, patients, sessions, branches, payments } = useClinic()
  const supabaseEnabled = isSupabaseConfigured()
  const activeBranches = useMemo(() => branches.filter((branch) => branch.isActive), [branches])
  const [patientSearch, setPatientSearch] = useState("")
  const [attachments, setAttachments] = useState<Attachment[]>([])
  const [uploading, setUploading] = useState(false)
  const [selectedDentalTreatmentIds, setSelectedDentalTreatmentIds] = useState<string[]>([])
  const [dentalPaymentMode, setDentalPaymentMode] = useState<"loose" | "linked">("loose")

  const form = useForm<PaymentFormData>({
    resolver: zodResolver(paymentSchema),
    defaultValues: getDefaultValues(activeBranches[0]?.id),
  })

  const selectedPatientId = form.watch("patientId")
  const selectedBranchId = form.watch("branchId")
  const paymentKind = form.watch("paymentKind")
  const selectedMethod = form.watch("method")
  const selectedStatus = form.watch("status")
  const selectedMethodIsCard = selectedMethod.startsWith("tarjeta_")
  const isDentalClinic = clinic.clinicType === "dental"

  useEffect(() => {
    if (!selectedBranchId && activeBranches[0]) {
      form.setValue("branchId", activeBranches[0].id, { shouldDirty: false, shouldValidate: false })
    }
  }, [activeBranches, form, selectedBranchId])

  useEffect(() => {
    if (selectedMethodIsCard) return
    form.setValue("cardBrand", undefined, { shouldDirty: true, shouldValidate: false })
  }, [form, selectedMethodIsCard])

  useEffect(() => {
    if (selectedStatus !== "pendiente" || selectedMethod === "seguro") return
    if (!selectedMethod.startsWith("tarjeta_")) return
    form.setValue("cardBrand", undefined, { shouldDirty: true, shouldValidate: false })
  }, [form, selectedMethod, selectedStatus])

  useEffect(() => {
    if (!open) return
    form.reset(getDefaultValues(activeBranches[0]?.id, paymentToEdit))
    setAttachments(paymentToEdit?.attachments ?? [])
    setSelectedDentalTreatmentIds(paymentToEdit?.dentalTreatmentIds ?? [])
    setDentalPaymentMode((paymentToEdit?.dentalTreatmentIds?.length ?? 0) > 0 ? "linked" : "loose")
    setPatientSearch("")
  }, [activeBranches, form, open, paymentToEdit])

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
  const selectedPatient = patients.find((patient) => patient.id === selectedPatientId)
  const dentalTreatments = selectedPatient?.dentalTreatments ?? []
  const existingTreatmentIds = useMemo(() => {
    const currentPaymentId = paymentToEdit?.id
    return new Set(
      payments
        .filter((payment) => payment.id !== currentPaymentId)
        .flatMap((payment) => payment.dentalTreatmentIds ?? []),
    )
  }, [paymentToEdit?.id, payments])
  const selectableDentalTreatments = dentalTreatments.filter((treatment) =>
    selectedDentalTreatmentIds.includes(treatment.id) || !existingTreatmentIds.has(treatment.id),
  )
  const selectedDentalTreatments = selectableDentalTreatments.filter((treatment) =>
    selectedDentalTreatmentIds.includes(treatment.id),
  )

  useEffect(() => {
    setSelectedDentalTreatmentIds((prev) => {
      const next = prev.filter((id) => dentalTreatments.some((treatment) => treatment.id === id))

      if (next.length === prev.length && next.every((id, index) => id === prev[index])) {
        return prev
      }

      return next
    })
  }, [dentalTreatments])

  useEffect(() => {
    if (!isDentalClinic || paymentKind !== "individual" || dentalPaymentMode !== "linked" || selectedDentalTreatments.length === 0) return

    const nextAmount = selectedDentalTreatments.reduce((sum, treatment) => sum + treatment.amount, 0)
    const patientName = selectedPatient ? `${selectedPatient.firstName} ${selectedPatient.lastName}`.trim() : "Paciente"
    const nextDescription = buildDentalPaymentDescription(selectedDentalTreatments, patientName)
    const currentAmount = form.getValues("amount")
    const currentDescription = form.getValues("description") ?? ""

    if (currentAmount !== nextAmount) {
      form.setValue("amount", nextAmount, { shouldDirty: true, shouldValidate: true })
    }

    if (currentDescription !== nextDescription) {
      form.setValue("description", nextDescription, { shouldDirty: true, shouldValidate: false })
    }
  }, [dentalPaymentMode, form, isDentalClinic, paymentKind, selectedDentalTreatments, selectedPatient])

  useEffect(() => {
    if (!isDentalClinic || dentalPaymentMode !== "loose") return
    if (selectedDentalTreatmentIds.length === 0) return
    setSelectedDentalTreatmentIds([])
  }, [dentalPaymentMode, isDentalClinic, selectedDentalTreatmentIds.length])

  const handleFilesSelected = async (event: ChangeEvent<HTMLInputElement>) => {
    try {
      setUploading(true)
      const uploaded = supabaseEnabled
        ? await uploadFilesToStorage(event.target.files, clinic.id, "payments", "pay-att")
        : await filesToAttachments(event.target.files, "pay-att")

      if (uploaded.length === 0) {
        toast.error("Solo se permiten archivos PDF o imagenes")
        return
      }

      setAttachments(uploaded.slice(0, 1))
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo cargar el comprobante")
    } finally {
      setUploading(false)
      event.target.value = ""
    }
  }

  const removeAttachment = async (id: string) => {
    const target = attachments.find((attachment) => attachment.id === id)
    setAttachments((prev) => prev.filter((attachment) => attachment.id !== id))

    if (supabaseEnabled && target?.storagePath) {
      try {
        await deleteDocumentFromStorage(target.storagePath)
      } catch (error) {
        console.error("No se pudo eliminar comprobante del pago", error)
      }
    }
  }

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
      linkedSessionIds:
        data.paymentKind === "cuponera"
          ? paymentToEdit?.paymentKind === "cuponera"
            ? (paymentToEdit.linkedSessionIds ?? [])
            : []
          : undefined,
      dentalTreatmentIds:
        data.paymentKind === "individual" && dentalPaymentMode === "linked"
          ? selectedDentalTreatmentIds
          : [],
      attachments,
    }
    onSubmit(submitData)
    form.reset(getDefaultValues(activeBranches[0]?.id))
    setAttachments([])
    setSelectedDentalTreatmentIds([])
    onOpenChange(false)
  }

  const handleError = () => {
    toast.error("Corrige los datos del pago antes de guardar")
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-[500px]">
        <DialogHeader>
          <DialogTitle>{paymentToEdit ? "Editar pago" : "Registrar pago"}</DialogTitle>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(handleSubmit, handleError)} className="flex flex-col gap-4">
            <FormField
              control={form.control}
              name="paymentKind"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Tipo de cobro</FormLabel>
                  <Select
                    onValueChange={(value) => field.onChange(value)}
                    value={isDentalClinic ? "individual" : field.value}
                    disabled={isDentalClinic}
                  >
                    <FormControl>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      <SelectItem value="individual">Pago individual</SelectItem>
                      {!isDentalClinic ? <SelectItem value="cuponera">Cuponera</SelectItem> : null}
                    </SelectContent>
                  </Select>
                  {isDentalClinic ? (
                    <p className="text-xs text-muted-foreground">
                      En odontología usamos solo pagos individuales. La cuponera queda reservada para fisioterapia.
                    </p>
                  ) : null}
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

            {isDentalClinic && paymentKind === "individual" && selectedPatient ? (
              <div className="rounded-lg border p-3">
                <div className="mb-3">
                  <p className="text-sm font-medium">Tratamientos dentales a cobrar</p>
                  <p className="text-xs text-muted-foreground">
                    Elige si este cobro es suelto o si corresponde a un tratamiento ya cargado.
                  </p>
                </div>
                <div className="mb-3 grid gap-2 sm:grid-cols-2">
                  <button
                    type="button"
                    className={`rounded-md border px-3 py-2 text-left text-sm transition ${
                      dentalPaymentMode === "loose" ? "border-primary bg-primary/5" : "bg-background"
                    }`}
                    onClick={() => setDentalPaymentMode("loose")}
                  >
                    <span className="block font-medium">Pago suelto</span>
                    <span className="text-xs text-muted-foreground">Cobro libre, sin vincular a un tratamiento cargado.</span>
                  </button>
                  <button
                    type="button"
                    className={`rounded-md border px-3 py-2 text-left text-sm transition ${
                      dentalPaymentMode === "linked" ? "border-primary bg-primary/5" : "bg-background"
                    }`}
                    onClick={() => setDentalPaymentMode("linked")}
                  >
                    <span className="block font-medium">Vinculado a tratamiento</span>
                    <span className="text-xs text-muted-foreground">Asocia uno o varios tratamientos y completa monto/descripción.</span>
                  </button>
                </div>

                {dentalPaymentMode === "linked" ? (
                  selectableDentalTreatments.length === 0 ? (
                    <p className="text-sm text-muted-foreground">No hay tratamientos dentales disponibles para este paciente.</p>
                  ) : (
                    <div className="space-y-2">
                      {selectableDentalTreatments.map((treatment) => {
                        const checked = selectedDentalTreatmentIds.includes(treatment.id)
                        return (
                          <label key={treatment.id} className="flex items-start gap-3 rounded-md border bg-muted/20 px-3 py-2">
                            <Checkbox
                              checked={checked}
                              onCheckedChange={(nextChecked) => {
                                setSelectedDentalTreatmentIds((prev) =>
                                  nextChecked
                                    ? [...prev, treatment.id]
                                    : prev.filter((id) => id !== treatment.id),
                                )
                              }}
                            />
                            <div className="min-w-0 flex-1">
                              <p className="text-sm font-medium">
                                {treatment.planName}
                                {treatment.tooth ? ` - pieza ${treatment.tooth}` : ""}
                              </p>
                              <p className="text-xs text-muted-foreground">
                                ${treatment.amount.toLocaleString("es-AR")}
                                {treatment.notes ? ` | ${treatment.notes}` : ""}
                              </p>
                            </div>
                          </label>
                        )
                      })}
                    </div>
                  )
                ) : (
                  <p className="text-sm text-muted-foreground">
                    Este pago se registrará como cobro administrativo libre. Puedes completar monto, fecha y descripción manualmente.
                  </p>
                )}
              </div>
            ) : null}

            <div className="grid grid-cols-2 gap-4">
              <FormField
                control={form.control}
                name="amount"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Monto ($)</FormLabel>
                    <FormControl>
                      <Input type="number" min={0} step={1} {...field} />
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
                    {selectedStatus === "pendiente" ? (
                      <p className="text-xs text-muted-foreground">
                        Si todavía no se cobró, puedes dejarlo sin uso práctico o marcar `Seguro` cuando quede pendiente para esa entidad.
                      </p>
                    ) : null}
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

            <div className="flex flex-col gap-2">
              <FormLabel htmlFor="paymentAttachment">Comprobante (opcional)</FormLabel>
              <Input
                id="paymentAttachment"
                type="file"
                accept=".pdf,image/*"
                disabled={uploading || form.formState.isSubmitting}
                onChange={handleFilesSelected}
              />
              <p className="text-xs text-muted-foreground">
                {uploading ? "Subiendo comprobante..." : "Puedes adjuntar una imagen o PDF del comprobante."}
              </p>

              {attachments.map((attachment) => (
                <div key={attachment.id} className="flex items-center justify-between rounded-md border bg-muted/40 px-3 py-2 text-sm">
                  <a href={attachment.url} target="_blank" rel="noreferrer" className="flex items-center gap-2 hover:underline">
                    <Paperclip className="h-4 w-4 text-muted-foreground" />
                    {attachment.name}
                  </a>
                  <Button type="button" variant="ghost" size="icon-sm" onClick={() => void removeAttachment(attachment.id)}>
                    <X className="h-4 w-4" />
                  </Button>
                </div>
              ))}
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={form.formState.isSubmitting || uploading}>
                Cancelar
              </Button>
              <Button type="submit" disabled={form.formState.isSubmitting || uploading}>
                {form.formState.isSubmitting ? "Guardando..." : paymentToEdit ? "Guardar cambios" : "Registrar pago"}
              </Button>
            </div>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  )
}
