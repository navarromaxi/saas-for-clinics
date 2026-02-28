"use client"

import { Plus, Trash2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import type { SessionMeasurement } from "@/lib/types"

interface SessionMeasurementsFieldProps {
  measurements: SessionMeasurement[]
  onChange: (measurements: SessionMeasurement[]) => void
}

function createMeasurement(): SessionMeasurement {
  return {
    id: `measure-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    joint: "",
    movement: "",
    side: "derecho",
    valueDegrees: 0,
    notes: "",
  }
}

export function SessionMeasurementsField({ measurements, onChange }: SessionMeasurementsFieldProps) {
  const updateMeasurement = (id: string, data: Partial<SessionMeasurement>) => {
    onChange(measurements.map((item) => (item.id === id ? { ...item, ...data } : item)))
  }

  const removeMeasurement = (id: string) => {
    onChange(measurements.filter((item) => item.id !== id))
  }

  return (
    <div className="flex flex-col gap-3 rounded-md border p-3">
      <div className="flex items-center justify-between gap-3">
        <div>
          <Label className="text-sm">Rangos articulares</Label>
          <p className="text-xs text-muted-foreground">
            Registra mediciones por articulacion, movimiento y lado para comparar evolucion.
          </p>
        </div>
        <Button type="button" variant="outline" size="sm" onClick={() => onChange([...measurements, createMeasurement()])}>
          <Plus className="mr-1.5 h-3.5 w-3.5" />
          Agregar medicion
        </Button>
      </div>

      {measurements.length === 0 ? (
        <p className="text-sm text-muted-foreground">No hay mediciones cargadas en esta sesion.</p>
      ) : (
        <div className="flex flex-col gap-3">
          {measurements.map((measurement) => (
            <div key={measurement.id} className="rounded-md border bg-muted/20 p-3">
              <div className="grid gap-3 md:grid-cols-4">
                <div className="flex flex-col gap-1.5">
                  <Label className="text-xs">Articulacion</Label>
                  <Input
                    value={measurement.joint}
                    onChange={(e) => updateMeasurement(measurement.id, { joint: e.target.value })}
                    placeholder="Ej: Hombro"
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <Label className="text-xs">Movimiento</Label>
                  <Input
                    value={measurement.movement}
                    onChange={(e) => updateMeasurement(measurement.id, { movement: e.target.value })}
                    placeholder="Ej: Flexion"
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <Label className="text-xs">Lado</Label>
                  <Select value={measurement.side} onValueChange={(value) => updateMeasurement(measurement.id, { side: value as SessionMeasurement["side"] })}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="derecho">Derecho</SelectItem>
                      <SelectItem value="izquierdo">Izquierdo</SelectItem>
                      <SelectItem value="bilateral">Bilateral</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="flex flex-col gap-1.5">
                  <Label className="text-xs">Valor (grados)</Label>
                  <Input
                    type="number"
                    min={0}
                    value={measurement.valueDegrees}
                    onChange={(e) => updateMeasurement(measurement.id, { valueDegrees: Number(e.target.value) || 0 })}
                    placeholder="0"
                  />
                </div>
              </div>

              <div className="mt-3 flex items-end gap-3">
                <div className="flex-1">
                  <Label className="text-xs">Observacion</Label>
                  <Input
                    value={measurement.notes ?? ""}
                    onChange={(e) => updateMeasurement(measurement.id, { notes: e.target.value })}
                    placeholder="Opcional"
                  />
                </div>
                <Button type="button" variant="ghost" size="icon" onClick={() => removeMeasurement(measurement.id)}>
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
