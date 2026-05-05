"use client"

import { Smile } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import {
  DENTAL_ODONTOGRAM_ROWS,
  DENTAL_TOOTH_STATUS_OPTIONS,
  getDentalToothStatusMeta,
} from "@/lib/dental-odontogram"
import type { DentalToothRecord, DentalToothStatus } from "@/lib/types"
import { useMemo, useState } from "react"

interface DentalOdontogramFieldProps {
  records: DentalToothRecord[]
  onChange: (records: DentalToothRecord[]) => void
  title?: string
  description?: string
}

const DEFAULT_SELECTED_TOOTH = "11"

function normalizeEditableRecords(records: DentalToothRecord[] | undefined) {
  if (!Array.isArray(records)) return []

  return records
    .filter((record) => record && typeof record.tooth === "string" && typeof record.status === "string")
    .map((record) => ({
      tooth: record.tooth,
      status: record.status,
      notes: record.notes,
    }))
    .sort((a, b) => a.tooth.localeCompare(b.tooth))
}

export function DentalOdontogramField({
  records,
  onChange,
  title = "Odontograma",
  description = "Actualiza el estado actual de las piezas tratadas en esta consulta.",
}: DentalOdontogramFieldProps) {
  const [selectedTooth, setSelectedTooth] = useState(DEFAULT_SELECTED_TOOTH)
  const normalizedRecords = useMemo(() => normalizeEditableRecords(records), [records])
  const recordsMap = useMemo(() => new Map(normalizedRecords.map((record) => [record.tooth, record])), [normalizedRecords])
  const selectedRecord = recordsMap.get(selectedTooth)
  const selectedStatus = selectedRecord?.status
  const statusSummary = DENTAL_TOOTH_STATUS_OPTIONS
    .map((option) => ({
      ...option,
      total: normalizedRecords.filter((record) => record.status === option.value).length,
    }))
    .filter((option) => option.total > 0)

  const updateSelectedTooth = (next: { status?: DentalToothStatus; notes?: string }) => {
    const current = normalizedRecords.find((record) => record.tooth === selectedTooth)
    const status = next.status ?? current?.status
    const notes = next.notes ?? current?.notes

    if (!status) {
      onChange(normalizedRecords.filter((record) => record.tooth !== selectedTooth))
      return
    }

    const withoutCurrent = normalizedRecords.filter((record) => record.tooth !== selectedTooth)
    onChange(
      [...withoutCurrent, {
        tooth: selectedTooth,
        status,
        notes,
      }].sort((a, b) => a.tooth.localeCompare(b.tooth)),
    )
  }

  const clearSelectedTooth = () => {
    onChange(normalizedRecords.filter((record) => record.tooth !== selectedTooth))
  }

  return (
    <div className="space-y-4 rounded-xl border p-4">
      <div>
        <p className="text-sm font-semibold">{title}</p>
        <p className="text-xs text-muted-foreground">{description}</p>
      </div>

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
            El odontograma muestra el estado actual acumulado del paciente. Cada consulta puede actualizarlo.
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
                placeholder="Ej: caries controlada, restauración nueva, revisar en próximo control."
                rows={4}
                disabled={!selectedStatus}
              />
            </div>

            <button
              type="button"
              onClick={clearSelectedTooth}
              disabled={!selectedRecord}
              className="text-xs font-medium text-muted-foreground underline-offset-4 hover:underline disabled:cursor-not-allowed disabled:no-underline"
            >
              Limpiar pieza seleccionada
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
