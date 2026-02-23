"use client"

import { useState } from "react"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Switch } from "@/components/ui/switch"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { useClinic } from "@/lib/store"
import { toast } from "sonner"
import type { WeekSchedule } from "@/lib/types"

const dayNames: Record<string, string> = {
  lunes: "Lunes",
  martes: "Martes",
  miercoles: "Miercoles",
  jueves: "Jueves",
  viernes: "Viernes",
  sabado: "Sabado",
  domingo: "Domingo",
}

const dayOrder = ["lunes", "martes", "miercoles", "jueves", "viernes", "sabado", "domingo"]

export function ScheduleSettings() {
  const { clinic, updateClinic } = useClinic()
  const [schedule, setSchedule] = useState<WeekSchedule>(clinic.schedule)

  const handleToggle = (day: string, enabled: boolean) => {
    setSchedule((prev) => ({
      ...prev,
      [day]: { ...prev[day], enabled },
    }))
  }

  const handleTimeChange = (day: string, field: "start" | "end", value: string) => {
    setSchedule((prev) => ({
      ...prev,
      [day]: { ...prev[day], [field]: value },
    }))
  }

  const handleSave = () => {
    updateClinic({ schedule })
    toast.success("Horarios de atencion actualizados")
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Horarios de atencion</CardTitle>
        <CardDescription>Configure los dias y horarios de atencion de la clinica</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="flex flex-col gap-4">
          {dayOrder.map((day) => {
            const daySchedule = schedule[day]
            if (!daySchedule) return null
            return (
              <div
                key={day}
                className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between rounded-lg border p-3"
              >
                <div className="flex items-center gap-3">
                  <Switch
                    id={`day-${day}`}
                    checked={daySchedule.enabled}
                    onCheckedChange={(checked) => handleToggle(day, checked)}
                  />
                  <Label
                    htmlFor={`day-${day}`}
                    className={`w-24 font-medium ${!daySchedule.enabled ? "text-muted-foreground" : ""}`}
                  >
                    {dayNames[day]}
                  </Label>
                </div>
                {daySchedule.enabled ? (
                  <div className="flex items-center gap-2">
                    <Input
                      type="time"
                      value={daySchedule.start}
                      onChange={(e) => handleTimeChange(day, "start", e.target.value)}
                      className="w-32"
                    />
                    <span className="text-sm text-muted-foreground">a</span>
                    <Input
                      type="time"
                      value={daySchedule.end}
                      onChange={(e) => handleTimeChange(day, "end", e.target.value)}
                      className="w-32"
                    />
                  </div>
                ) : (
                  <span className="text-sm text-muted-foreground">Cerrado</span>
                )}
              </div>
            )
          })}
          <div className="flex justify-end pt-2">
            <Button onClick={handleSave}>Guardar horarios</Button>
          </div>
        </div>
      </CardContent>
    </Card>
  )
}
