"use client"

import { useMemo } from "react"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { useClinic } from "@/lib/store"
import { getProfessionalDisplayName } from "@/lib/professionals"

interface ProfessionalNameFieldProps {
  value: string
  onChange: (value: string) => void
  label?: string
  inputId?: string
  placeholder?: string
}

export function ProfessionalNameField({
  value,
  onChange,
  label = "Profesional que atiende",
  inputId = "professionalName",
  placeholder = "Ej: Dra. Ana Gomez",
}: ProfessionalNameFieldProps) {
  const { professionals } = useClinic()
  const activeProfessionals = useMemo(
    () => professionals.filter((professional) => professional.isActive),
    [professionals],
  )

  return (
    <div className="flex flex-col gap-2">
      <Label>{label}</Label>
      {activeProfessionals.length > 0 ? (
        <Select
          value="__none__"
          onValueChange={(selected) => {
            if (selected === "__none__") return
            onChange(selected)
          }}
        >
          <SelectTrigger>
            <SelectValue placeholder="Elegir de la lista (opcional)" />
          </SelectTrigger>
          <SelectContent>
            {activeProfessionals.map((professional) => {
              const displayName = getProfessionalDisplayName(professional)
              return (
                <SelectItem key={professional.id} value={displayName}>
                  {displayName}
                  {professional.role ? ` - ${professional.role}` : ""}
                </SelectItem>
              )
            })}
          </SelectContent>
        </Select>
      ) : null}
      <Input
        id={inputId}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
      />
      {activeProfessionals.length > 0 ? (
        <p className="text-xs text-muted-foreground">
          Puedes elegir un profesional ya cargado o escribir uno manualmente.
        </p>
      ) : null}
    </div>
  )
}
