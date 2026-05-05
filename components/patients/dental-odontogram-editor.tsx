"use client"

import { useEffect, useMemo, useState } from "react"
import { Save } from "lucide-react"
import { toast } from "sonner"
import { DentalOdontogramField } from "@/components/dental/dental-odontogram-field"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { normalizeDentalOdontogram, summarizeDentalOdontogram } from "@/lib/dental-odontogram"
import { useClinic } from "@/lib/store"
import type { DentalToothRecord, Patient } from "@/lib/types"

interface DentalOdontogramEditorProps {
  patient: Patient
}

export function DentalOdontogramEditor({ patient }: DentalOdontogramEditorProps) {
  const { updatePatient } = useClinic()
  const [records, setRecords] = useState<DentalToothRecord[]>(() => normalizeDentalOdontogram(patient.dentalOdontogram))

  useEffect(() => {
    setRecords(normalizeDentalOdontogram(patient.dentalOdontogram))
  }, [patient.dentalOdontogram, patient.id])

  const originalSerialized = useMemo(
    () => JSON.stringify(normalizeDentalOdontogram(patient.dentalOdontogram)),
    [patient.dentalOdontogram],
  )
  const currentSerialized = useMemo(() => JSON.stringify(records), [records])
  const isDirty = originalSerialized !== currentSerialized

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
      <CardHeader className="flex flex-row items-center justify-between gap-4">
        <CardTitle className="text-base">Odontograma actual del paciente</CardTitle>
        <Button type="button" onClick={handleSave} disabled={!isDirty}>
          <Save className="mr-2 h-4 w-4" />
          Guardar cambios
        </Button>
      </CardHeader>
      <CardContent>
        <DentalOdontogramField
          records={records}
          onChange={setRecords}
          title="Odontograma"
          description="Modifica el estado actual de las piezas. Este mapa se ve completo desde la ficha del paciente."
        />
      </CardContent>
    </Card>
  )
}
