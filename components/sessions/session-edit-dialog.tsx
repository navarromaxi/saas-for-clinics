"use client"

import { useEffect, useMemo, useState, type ChangeEvent } from "react"
import { isValid, parseISO } from "date-fns"
import { Paperclip, X } from "lucide-react"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Label } from "@/components/ui/label"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Button } from "@/components/ui/button"
import { filesToAttachments } from "@/lib/attachments"
import type { Attachment, Session } from "@/lib/types"
import { toast } from "sonner"
import { useClinic } from "@/lib/store"
import { isSupabaseConfigured } from "@/lib/supabase/client"
import { deleteDocumentFromStorage, uploadFilesToStorage } from "@/lib/supabase/storage"
import { SessionMeasurementsField } from "@/components/sessions/session-measurements-field"
import {
  getAssignedPackagePayment,
  getPackageUsage,
  getSessionPaymentCoverage,
  isPackagePayment,
} from "@/lib/payment-packages"

interface SessionEditDialogProps {
  open: boolean
  session: Session | null
  onOpenChange: (open: boolean) => void
  onSave: (sessionId: string, data: Partial<Session>, packagePaymentId?: string) => void
}

function createInitialForm(session: Session | null) {
  return {
    branchId: session?.branchId ?? "",
    professionalName: session?.professionalName ?? "",
    exerciseCategoryId: session?.exerciseCategoryId ?? "",
    exerciseSubcategoryId: session?.exerciseSubcategoryId ?? "",
    date: session?.date ?? "",
    duration: session?.duration ?? 45,
    type: session?.type ?? "Sesion de tratamiento",
    objectives: session?.objectives ?? "",
    techniques: session?.techniques ?? "",
    evolution: session?.evolution ?? "",
    notes: session?.notes ?? "",
  }
}

export function SessionEditDialog({ open, session, onOpenChange, onSave }: SessionEditDialogProps) {
  const { clinic, payments, patients, branches, sessionTypes, exerciseCategories, exerciseSubcategories } = useClinic()
  const supabaseEnabled = isSupabaseConfigured()
  const activeBranches = branches.filter((branch) => branch.isActive)
  const selectableBranches = session
    ? Array.from(new Map([...activeBranches, ...branches.filter((branch) => branch.id === session.branchId)].map((branch) => [branch.id, branch])).values())
    : activeBranches
  const [form, setForm] = useState(() => createInitialForm(session))
  const [attachments, setAttachments] = useState<Attachment[]>(() =>
    Array.isArray(session?.attachments) ? session.attachments : [],
  )
  const [measurements, setMeasurements] = useState(() => session?.measurements ?? [])
  const [packagePaymentId, setPackagePaymentId] = useState<string>("none")
  const [packageSearch, setPackageSearch] = useState("")
  const [uploadingDocs, setUploadingDocs] = useState(false)
  const activeSessionTypes = useMemo(
    () => sessionTypes.filter((item) => item.isActive).sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name)),
    [sessionTypes],
  )
  const selectableSessionTypes = useMemo(
    () => (session
      ? Array.from(new Map([...activeSessionTypes, ...sessionTypes.filter((item) => item.name === session.type)].map((item) => [item.name, item])).values())
      : activeSessionTypes),
    [activeSessionTypes, session, sessionTypes],
  )
  const sessionTypeOptions = selectableSessionTypes.length > 0
    ? selectableSessionTypes
    : [{ id: "stype-fallback", clinicId: "", name: session?.type || "Sesion de tratamiento", isActive: true, sortOrder: 1 }]
  const selectableExerciseCategories = useMemo(() => {
    const activeCategories = exerciseCategories.filter((category) => category.isActive)
    if (!session?.exerciseCategoryId) {
      return activeCategories.sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name))
    }

    return Array.from(
      new Map(
        [...activeCategories, ...exerciseCategories.filter((category) => category.id === session.exerciseCategoryId)]
          .map((category) => [category.id, category]),
      ).values(),
    ).sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name))
  }, [exerciseCategories, session?.exerciseCategoryId])

  const selectableExerciseSubcategories = useMemo(() => {
    if (!form.exerciseCategoryId) return []
    const activeSubcategories = exerciseSubcategories.filter(
      (subcategory) => subcategory.categoryId === form.exerciseCategoryId && subcategory.isActive,
    )
    if (!session?.exerciseSubcategoryId) {
      return activeSubcategories.sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name))
    }

    return Array.from(
      new Map(
        [...activeSubcategories, ...exerciseSubcategories.filter((subcategory) => subcategory.id === session.exerciseSubcategoryId)]
          .map((subcategory) => [subcategory.id, subcategory]),
      ).values(),
    ).sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name))
  }, [exerciseSubcategories, form.exerciseCategoryId, session?.exerciseSubcategoryId])

  useEffect(() => {
    setForm(createInitialForm(session))
    setAttachments(Array.isArray(session?.attachments) ? session.attachments : [])
    setMeasurements(session?.measurements ?? [])
    setPackagePaymentId(session ? getAssignedPackagePayment(payments, session.id)?.id ?? "none" : "none")
    setPackageSearch("")
  }, [payments, session])

  useEffect(() => {
    if (!form.exerciseSubcategoryId) return
    const isStillValid = selectableExerciseSubcategories.some(
      (subcategory) => subcategory.id === form.exerciseSubcategoryId,
    )
    if (!isStillValid) {
      setForm((prev) => ({ ...prev, exerciseSubcategoryId: "" }))
    }
  }, [form.exerciseSubcategoryId, selectableExerciseSubcategories])

  const directPaymentCoverage = session ? getSessionPaymentCoverage(payments, session.id) : null
  const hasDirectIndividualPayment = Boolean(
    directPaymentCoverage && directPaymentCoverage.type === "individual",
  )
  const packagePaymentsForAssignment = useMemo(() => {
    if (!session) return []

    const query = packageSearch.trim().toLowerCase()

    return payments
      .filter((payment) => {
        if (!isPackagePayment(payment)) return false
        if (payment.status !== "pagado") return false
        const usage = getPackageUsage(payment)
        const currentlyAssigned = (payment.linkedSessionIds ?? []).includes(session.id)
        return usage.remaining > 0 || currentlyAssigned
      })
      .filter((payment) => {
        if (!query) return true
        const owner = patients.find((item) => item.id === payment.patientId)
        const ownerName = owner ? `${owner.firstName} ${owner.lastName}`.toLowerCase() : ""
        const accountName = payment.accountName?.toLowerCase() ?? ""
        const description = payment.description?.toLowerCase() ?? ""
        return ownerName.includes(query) || accountName.includes(query) || description.includes(query)
      })
      .sort((a, b) => {
        const aMatchesPatient = a.patientId === session.patientId
        const bMatchesPatient = b.patientId === session.patientId
        if (aMatchesPatient !== bMatchesPatient) return aMatchesPatient ? -1 : 1
        return b.date.localeCompare(a.date)
      })
  }, [packageSearch, patients, payments, session])

  const handleFilesSelected = async (event: ChangeEvent<HTMLInputElement>) => {
    try {
      setUploadingDocs(true)
      const newAttachments = supabaseEnabled
        ? await uploadFilesToStorage(event.target.files, clinic.id, "sessions", "ses-att")
        : await filesToAttachments(event.target.files, "ses-att")

      if (newAttachments.length === 0) {
        toast.error("Solo se permiten archivos PDF o imagenes")
        return
      }
      setAttachments((prev) => [...prev, ...newAttachments])
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudieron cargar los documentos")
    } finally {
      setUploadingDocs(false)
      event.target.value = ""
    }
  }

  const removeAttachment = async (id: string) => {
    const target = attachments.find((att) => att.id === id)
    setAttachments((prev) => prev.filter((att) => att.id !== id))

    if (supabaseEnabled && target?.storagePath) {
      try {
        await deleteDocumentFromStorage(target.storagePath)
      } catch (error) {
        console.error("No se pudo eliminar el archivo de Storage", error)
      }
    }
  }

  const handleSave = () => {
    if (!session) return
    if (!form.date || !form.type || form.duration <= 0) {
      toast.error("Completa fecha, tipo y duracion para guardar")
      return
    }
    if (form.duration < 15 || form.duration > 240) {
      toast.error("La duracion debe estar entre 15 y 240 minutos")
      return
    }

    const sessionDate = parseISO(form.date)
    if (!isValid(sessionDate)) {
      toast.error("La fecha ingresada no es valida")
      return
    }

    onSave(session.id, {
      branchId: form.branchId || undefined,
      professionalName: form.professionalName.trim(),
      exerciseCategoryId: form.exerciseCategoryId || undefined,
      exerciseSubcategoryId: form.exerciseSubcategoryId || undefined,
      date: form.date,
      duration: Number(form.duration) || 0,
      type: form.type,
      objectives: form.objectives,
      techniques: form.techniques,
      evolution: form.evolution,
      notes: form.notes,
      measurements: measurements.filter((measurement) => measurement.joint.trim() && measurement.movement.trim()),
      attachments,
    }, hasDirectIndividualPayment ? undefined : packagePaymentId === "none" ? undefined : packagePaymentId)
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Editar sesion</DialogTitle>
        </DialogHeader>

        <div className="flex flex-col gap-4">
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <div className="flex flex-col gap-1.5">
              <Label>Sucursal *</Label>
              <Select
                value={form.branchId}
                onValueChange={(value) => setForm((prev) => ({ ...prev, branchId: value }))}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Seleccionar sucursal" />
                </SelectTrigger>
                <SelectContent>
                  {selectableBranches.map((branch) => (
                    <SelectItem key={branch.id} value={branch.id}>
                      {branch.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label>Fecha *</Label>
              <Input
                type="date"
                value={form.date}
                onChange={(e) => setForm((prev) => ({ ...prev, date: e.target.value }))}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label>Duracion *</Label>
              <Input
                type="number"
                min={1}
                value={form.duration}
                onChange={(e) => setForm((prev) => ({ ...prev, duration: Number(e.target.value) }))}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label>Tipo *</Label>
              <Select
                value={form.type}
                onValueChange={(value) => setForm((prev) => ({ ...prev, type: value }))}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {sessionTypeOptions.map((sessionType) => (
                    <SelectItem key={sessionType.id} value={sessionType.name}>
                      {sessionType.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="sessionEditProfessionalName">Profesional que atiende</Label>
            <Input
              id="sessionEditProfessionalName"
              value={form.professionalName}
              onChange={(e) => setForm((prev) => ({ ...prev, professionalName: e.target.value }))}
              placeholder="Ej: Lic. Juan Perez"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <Label>Objetivos</Label>
            <Textarea rows={2} value={form.objectives} onChange={(e) => setForm((prev) => ({ ...prev, objectives: e.target.value }))} />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label>Tecnicas</Label>
            <Textarea rows={2} value={form.techniques} onChange={(e) => setForm((prev) => ({ ...prev, techniques: e.target.value }))} />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label>Categoria</Label>
              <Select
                value={form.exerciseCategoryId || "none"}
                onValueChange={(value) =>
                  setForm((prev) => ({
                    ...prev,
                    exerciseCategoryId: value === "none" ? "" : value,
                    exerciseSubcategoryId: "",
                  }))}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Seleccionar categoria" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Sin categoria</SelectItem>
                  {selectableExerciseCategories.map((category) => (
                    <SelectItem key={category.id} value={category.id}>
                      {category.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label>Subcategoria</Label>
              <Select
                value={form.exerciseSubcategoryId || "none"}
                onValueChange={(value) => setForm((prev) => ({ ...prev, exerciseSubcategoryId: value === "none" ? "" : value }))}
                disabled={!form.exerciseCategoryId}
              >
                <SelectTrigger>
                  <SelectValue placeholder={form.exerciseCategoryId ? "Seleccionar subcategoria" : "Primero elige categoria"} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Sin subcategoria</SelectItem>
                  {selectableExerciseSubcategories.map((subcategory) => (
                    <SelectItem key={subcategory.id} value={subcategory.id}>
                      {subcategory.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label>Evolucion</Label>
            <Textarea rows={2} value={form.evolution} onChange={(e) => setForm((prev) => ({ ...prev, evolution: e.target.value }))} />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label>Notas</Label>
            <Textarea rows={2} value={form.notes} onChange={(e) => setForm((prev) => ({ ...prev, notes: e.target.value }))} />
          </div>

          <div className="flex flex-col gap-1.5">
            <Label>Cuponera asociada</Label>
            {hasDirectIndividualPayment ? (
              <p className="text-sm text-muted-foreground">
                Esta sesion ya tiene un pago individual asociado. Si quieres usar cuponera, primero deja de cobrarla como pago individual.
              </p>
            ) : (
              <>
                <Input
                  value={packageSearch}
                  onChange={(event) => setPackageSearch(event.target.value)}
                  placeholder="Buscar por paciente, cuenta o descripcion"
                />
                <Select value={packagePaymentId} onValueChange={setPackagePaymentId}>
                  <SelectTrigger>
                    <SelectValue placeholder="Sin cuponera asociada" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Sin cuponera asociada</SelectItem>
                    {packagePaymentsForAssignment.map((payment) => {
                      const usage = getPackageUsage(payment)
                      const owner = patients.find((item) => item.id === payment.patientId)
                      const ownerName = owner ? `${owner.firstName} ${owner.lastName}` : "Sin paciente"
                      const label = payment.accountName?.trim() || ownerName
                      return (
                        <SelectItem key={payment.id} value={payment.id}>
                          {label} - {usage.remaining} disponibles
                        </SelectItem>
                      )
                    })}
                  </SelectContent>
                </Select>
                <p className="text-xs text-muted-foreground">
                  Asocia esta sesion a una cuponera ya pagada con cupos disponibles. Puede pertenecer al paciente o a otra cuenta/institucion.
                </p>
              </>
            )}
          </div>

          <SessionMeasurementsField measurements={measurements} onChange={setMeasurements} />

          <div className="flex flex-col gap-2">
            <Label htmlFor="sessionEditDocuments">Cargar documentos (opcional)</Label>
            <Input
              id="sessionEditDocuments"
              type="file"
              accept=".pdf,image/*"
              multiple
              disabled={uploadingDocs}
              onChange={handleFilesSelected}
            />
            <p className="text-xs text-muted-foreground">
              {uploadingDocs ? "Subiendo documentos..." : "Puedes agregar imagenes o PDF y quitar los existentes."}
            </p>

            {attachments.length > 0 && (
              <div className="mt-1 flex flex-col gap-2">
                {attachments.map((att) => (
                  <div key={att.id} className="flex items-center justify-between rounded-md border bg-muted/40 px-3 py-2 text-sm">
                    <a href={att.url} target="_blank" rel="noreferrer" className="flex items-center gap-2 text-foreground hover:underline">
                      <Paperclip className="h-4 w-4 text-muted-foreground" />
                      {att.name}
                    </a>
                    <Button type="button" variant="ghost" size="icon-sm" onClick={() => void removeAttachment(att.id)}>
                      <X className="h-4 w-4" />
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="button" onClick={handleSave}>
              Guardar cambios
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
