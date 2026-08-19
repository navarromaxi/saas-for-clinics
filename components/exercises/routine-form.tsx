"use client"

import { useEffect, useMemo, useState } from "react"
import type { Exercise, Routine } from "@/lib/types"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Label } from "@/components/ui/label"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { toast } from "sonner"
import { SectionedRoutineForm } from "@/components/exercises/sectioned-routine-form"
import { ModernRoutineForm } from "@/components/exercises/modern-routine-form"

type RoutineCreateData = Omit<Routine, "id" | "clinicId" | "createdAt" | "updatedAt">

interface RoutineFormProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  exercises: Exercise[]
  initialRoutine?: Routine | null
  onSubmit: (data: RoutineCreateData) => void
}

export function RoutineForm({ open, onOpenChange, exercises, initialRoutine, onSubmit }: RoutineFormProps) {
  return <ModernRoutineForm open={open} onOpenChange={onOpenChange} exercises={exercises} initialRoutine={initialRoutine} onSubmit={onSubmit} />
  const [name, setName] = useState("")
  const [description, setDescription] = useState("")
  const [goal, setGoal] = useState("")
  const [difficulty, setDifficulty] = useState<Routine["difficulty"]>("basico")
  const [selected, setSelected] = useState<Record<string, { checked: boolean; prescription: string; videoUrl: string }>>({})

  const selectedItems = useMemo(
    () =>
      exercises
        .filter((exercise) => selected[exercise.id]?.checked)
        .map((exercise, index) => ({
          exerciseId: exercise.id,
          order: index + 1,
          prescription: selected[exercise.id]?.prescription || undefined,
          videoUrl: selected[exercise.id]?.videoUrl || undefined,
        })),
    [exercises, selected],
  )

  const reset = () => {
    setName("")
    setDescription("")
    setGoal("")
    setDifficulty("basico")
    setSelected({})
  }

  const syncFromRoutine = (routine: Routine | null | undefined) => {
    if (!routine) {
      reset()
      return
    }

    setName(routine.name)
    setDescription(routine.description)
    setGoal(routine.goal)
    setDifficulty(routine.difficulty)
    const selectedMap: Record<string, { checked: boolean; prescription: string; videoUrl: string }> = {}
    routine.exerciseItems.forEach((item) => {
      selectedMap[item.exerciseId] = {
        checked: true,
        prescription: item.prescription ?? "",
        videoUrl: item.videoUrl ?? "",
      }
    })
    setSelected(selectedMap)
  }

  useEffect(() => {
    if (!open) return
    syncFromRoutine(initialRoutine)
  }, [open, initialRoutine])

  const handleSave = () => {
    if (!name.trim()) {
      toast.error("Ingrese un nombre para la rutina")
      return
    }
    if (selectedItems.length === 0) {
      toast.error("Seleccione al menos un ejercicio")
      return
    }

    onSubmit({
      name: name.trim(),
      description: description.trim(),
      goal: goal.trim(),
      difficulty,
      exerciseItems: selectedItems,
    })
    reset()
    onOpenChange(false)
  }

  const handleDialogChange = (nextOpen: boolean) => {
    if (!nextOpen) {
      reset()
    }
    onOpenChange(nextOpen)
  }

  return (
    <Dialog open={open} onOpenChange={handleDialogChange}>
      <DialogContent className="sm:max-w-[680px] max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{initialRoutine ? "Editar rutina" : "Nueva rutina"}</DialogTitle>
        </DialogHeader>

        <div className="flex flex-col gap-4">
          <div className="grid grid-cols-2 gap-4">
            <div className="flex flex-col gap-1.5">
              <Label>Nombre de rutina</Label>
              <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Ej: Lumbalgia inicial - Semana 1" />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label>Dificultad</Label>
              <Select value={difficulty} onValueChange={(value) => setDifficulty(value as Routine["difficulty"])}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="basico">Basico</SelectItem>
                  <SelectItem value="intermedio">Intermedio</SelectItem>
                  <SelectItem value="avanzado">Avanzado</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <Label>Objetivo</Label>
            <Input value={goal} onChange={(e) => setGoal(e.target.value)} placeholder="Ej: Reducir dolor lumbar y mejorar movilidad" />
          </div>

          <div className="flex flex-col gap-1.5">
            <Label>Descripcion</Label>
            <Textarea rows={2} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Detalles de la rutina..." />
          </div>

          <div className="flex flex-col gap-2">
            <Label>Ejercicios de la rutina</Label>
            <div className="rounded-md border p-3 space-y-3">
              {exercises.length === 0 && (
                <p className="text-sm text-muted-foreground">No hay ejercicios cargados aun.</p>
              )}
              {exercises.map((exercise) => {
                const rowState = selected[exercise.id] ?? { checked: false, prescription: "", videoUrl: "" }
                return (
                  <div key={exercise.id} className="rounded-md border p-2">
                    <div className="flex items-center gap-2">
                      <Checkbox
                        checked={rowState.checked}
                        onCheckedChange={(checked) =>
                          setSelected((prev) => ({
                            ...prev,
                            [exercise.id]: {
                              checked: Boolean(checked),
                              prescription: prev[exercise.id]?.prescription ?? "",
                              videoUrl: prev[exercise.id]?.videoUrl ?? exercise.videoUrl ?? "",
                            },
                          }))
                        }
                      />
                      <div className="min-w-0">
                        <p className="text-sm font-medium">{exercise.name}</p>
                        <p className="text-xs text-muted-foreground">{exercise.category} | {exercise.muscleGroup}</p>
                      </div>
                    </div>
                    {rowState.checked && (
                      <div className="mt-2 space-y-2">
                        <Input
                          value={rowState.prescription}
                          onChange={(e) =>
                            setSelected((prev) => ({
                              ...prev,
                              [exercise.id]: {
                                checked: true,
                                prescription: e.target.value,
                                videoUrl: prev[exercise.id]?.videoUrl ?? exercise.videoUrl ?? "",
                              },
                            }))
                          }
                          placeholder="Dosificacion (ej: 3 series x 12 repeticiones)"
                        />
                        <Input
                          value={rowState.videoUrl}
                          onChange={(e) =>
                            setSelected((prev) => ({
                              ...prev,
                              [exercise.id]: {
                                checked: true,
                                prescription: prev[exercise.id]?.prescription ?? "",
                                videoUrl: e.target.value,
                              },
                            }))
                          }
                          placeholder="Link de video (opcional)"
                        />
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => handleDialogChange(false)}>
              Cancelar
            </Button>
            <Button type="button" onClick={handleSave}>{initialRoutine ? "Guardar cambios" : "Guardar rutina"}</Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
