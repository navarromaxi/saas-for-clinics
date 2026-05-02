"use client"

import { useEffect, useMemo, useState } from "react"
import { Save, Smile, Trash2 } from "lucide-react"
import { toast } from "sonner"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { DENTAL_ODONTOGRAM_ROWS, DENTAL_TOOTH_STATUS_OPTIONS, getDentalToothStatusMeta, normalizeDentalOdontogram, summarizeDentalOdontogram } from "@/lib/dental-odontogram"
import { useClinic } from "@/lib/store"
import type { DentalToothStatus, Patient } from "@/lib/types"

interface DentalOdontogramEditorProps {
  patient: Patient
}

const DEFAULT_SELECTED_TOOTH = "11"

export function DentalOdontogramEditor({ patient }: DentalOdontogramEditorProps) {
  const { updatePatient } = useClinic()
  const [records, setRecords] = useState(() => normalizeDentalOdontogram(patient.dentalOdontogram))
  const [selectedTooth, setSelectedTooth] = useState(() => patient.dentalOdontogram?.[0]?.tooth ?? DEFAULT_SELECTED_TOOTH)

  useEffect(() => {
    setRecords(normalizeDentalOdontogram(patient.dentalOdontogram))
    setSelectedTooth(patient.dentalOdontogram?.[0]?.tooth ?? DEFAULT_SELECTED_TOOTH)
  }, [patient.dentalOdontogram, patient.id])

  const originalSerialized = useMemo(
    () => JSON.stringify(normalizeDentalOdontogram(patient.dentalOdontogram)),
    [patient.dentalOdontogram],
  )
  const currentSerialized = useMemo(() => JSON.stringify(records), [records])
  const isDirty = originalSerialized !== currentSerialized

  const recordsMap = useMemo(() => new Map(records.map((record) => [record.tooth, record])), [records])
  const selectedRecord = recordsMap.get(selectedTooth)
  const selectedStatus = selectedRecord?.status
  const statusSummary = DENTAL_TOOTH_STATUS_OPTIONS
    .map((option) => ({
      ...option,
      total: records.filter((record) => record.status === option.value).length,
    }))
    .filter((option) => option.total > 0)

  const updateSelectedTooth = (next: { status?: DentalToothStatus; notes?: string }) => {
    setRecords((prev) => {
      const current = prev.find((record) => record.tooth === selectedTooth)
      const status = next.status ?? current?.status
      const notes = next.notes ?? current?.notes

      if (!status) {
        return prev.filter((record) => record.tooth !== selectedTooth)
      }

      const normalized = {
        tooth: selectedTooth,
        status,
        notes: notes?.trim() || undefined,
      }

      const withoutCurrent = prev.filter((record) => record.tooth !== selectedTooth)
      return normalizeDentalOdontogram([...withoutCurrent, normalized])
    })
  }

  const clearSelectedTooth = () => {
    setRecords((prev) => prev.filter((record) => record.tooth !== selectedTooth))
  }

  const handleSave = () => {
    const normalized = normalizeDentalOdontogram(records)
    updatePatient(patient.id, {
      clinicId: patient.clinicId,
      dentalOdontogram: normalized,
      dentalOdontogramSummary: summarizeDentalOdontogram(normalized),
    })
    toast.success("Odontograma actualizado")
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Odontograma por pieza</CardTitle>
        <CardDescription>
          Marca el estado clínico de cada pieza y el sistema generará un resumen estructurado para la ficha del paciente.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        <div className="flex flex-wrap gap-2">
          {statusSummary.length === 0 ? (
            <Badge variant="outline">Sin piezas registradas</Badge>
          ) : (
            statusSummary.map((item) => (
              <Badge key={item.value} variant="outline" className={item.badgeClassName}>
                {item.label}: {item.total}
              </Badge>
            ))
          )}
        </div>

        <div className="grid gap-6 xl:grid-cols-[1.2fr_0.8fr]">
          <div className="space-y-4">
            <div className="rounded-xl border bg-muted/20 p-4">
              <div className="grid gap-3">
                {DENTAL_ODONTOGRAM_ROWS.map((row, index) => (
                  <div key={row.join("-")} className="grid grid-cols-8 gap-2">
                    {row.map((tooth) => {
                      const record = recordsMap.get(tooth)
                      const meta = getDentalToothStatusMeta(record?.status)
                      const isSelected = tooth === selectedTooth

                      return (
                        <button
                          key={tooth}
                          type="button"
                          onClick={() => setSelectedTooth(tooth)}
                          className={`rounded-xl border px-2 py-3 text-left transition ${
                            isSelected ? "border-primary ring-2 ring-primary/20" : "border-border hover:border-primary/40"
                          } ${meta ? meta.badgeClassName : "bg-background"}`}
                        >
                          <span className="block text-sm font-semibold">{tooth}</span>
                          <span className="mt-1 block text-[11px] leading-tight">
                            {meta?.label ?? (index < 2 ? "Superior" : "Inferior")}
                          </span>
                        </button>
                      )
                    })}
                  </div>
                ))}
              </div>
            </div>
            <p className="text-xs text-muted-foreground">
              Referencia visual en sistema FDI: cuadrantes superiores arriba y cuadrantes inferiores abajo.
            </p>
          </div>

          <div className="rounded-xl border p-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-sm font-semibold">Pieza {selectedTooth}</p>
                <p className="text-xs text-muted-foreground">
                  {selectedStatus ? `Estado actual: ${getDentalToothStatusMeta(selectedStatus)?.label}` : "Sin estado cargado"}
                </p>
              </div>
              <Smile className="h-5 w-5 text-muted-foreground" />
            </div>

            <div className="mt-4 space-y-4">
              <div className="space-y-1.5">
                <Label>Estado clínico</Label>
                <Select
                  value={selectedStatus ?? ""}
                  onValueChange={(value) => updateSelectedTooth({ status: value as DentalToothStatus })}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Seleccionar estado" />
                  </SelectTrigger>
                  <SelectContent>
                    {DENTAL_TOOTH_STATUS_OPTIONS.map((option) => (
                      <SelectItem key={option.value} value={option.value}>
                        {option.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label>Notas clínicas de la pieza</Label>
                <Textarea
                  value={selectedRecord?.notes ?? ""}
                  onChange={(event) => updateSelectedTooth({ notes: event.target.value })}
                  placeholder="Ej: caries oclusal, restauración antigua filtrada, control en 60 días."
                  rows={4}
                  disabled={!selectedStatus}
                />
                {!selectedStatus ? (
                  <p className="text-xs text-muted-foreground">Primero selecciona un estado para habilitar las notas de la pieza.</p>
                ) : null}
              </div>

              <div className="flex flex-wrap gap-2">
                <Button type="button" onClick={handleSave} disabled={!isDirty}>
                  <Save className="mr-2 h-4 w-4" />
                  Guardar odontograma
                </Button>
                <Button type="button" variant="outline" onClick={clearSelectedTooth} disabled={!selectedRecord}>
                  <Trash2 className="mr-2 h-4 w-4" />
                  Limpiar pieza
                </Button>
              </div>

              <div className="rounded-lg bg-muted/30 p-3 text-xs text-muted-foreground">
                El resumen de odontograma se regenera automáticamente al guardar para mantener consistente la ficha clínica dental.
              </div>
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  )
}
