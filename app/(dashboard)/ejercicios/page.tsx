"use client"

import { useState, useMemo, useCallback } from "react"
import { Plus } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Badge } from "@/components/ui/badge"
import { Separator } from "@/components/ui/separator"
import { StatusBadge } from "@/components/shared/status-badge"
import { PageHeader } from "@/components/shared/page-header"
import { SearchInput } from "@/components/shared/search-input"
import { ExerciseCard } from "@/components/exercises/exercise-card"
import { ExerciseForm } from "@/components/exercises/exercise-form"
import { EmptyState } from "@/components/shared/empty-state"
import { useClinic } from "@/lib/store"
import { toast } from "sonner"
import type { Exercise } from "@/lib/types"
import { Dumbbell } from "lucide-react"

export default function EjerciciosPage() {
  const { exercises, addExercise } = useClinic()
  const [formOpen, setFormOpen] = useState(false)
  const [viewExercise, setViewExercise] = useState<Exercise | null>(null)
  const [search, setSearch] = useState("")
  const [categoryFilter, setCategoryFilter] = useState<string>("todas")
  const [difficultyFilter, setDifficultyFilter] = useState<string>("todas")

  const handleSearch = useCallback((value: string) => {
    setSearch(value)
  }, [])

  const categories = useMemo(
    () => [...new Set(exercises.map((e) => e.category))],
    [exercises]
  )

  const filtered = useMemo(() => {
    let result = [...exercises]

    if (search) {
      const q = search.toLowerCase()
      result = result.filter(
        (e) =>
          e.name.toLowerCase().includes(q) ||
          e.muscleGroup.toLowerCase().includes(q) ||
          e.category.toLowerCase().includes(q)
      )
    }

    if (categoryFilter !== "todas") {
      result = result.filter((e) => e.category === categoryFilter)
    }

    if (difficultyFilter !== "todas") {
      result = result.filter((e) => e.difficulty === difficultyFilter)
    }

    return result
  }, [exercises, search, categoryFilter, difficultyFilter])

  const handleDownload = (exercise: Exercise) => {
    const content = [
      exercise.name.toUpperCase(),
      "=".repeat(exercise.name.length),
      "",
      `Categoria: ${exercise.category}`,
      `Grupo muscular: ${exercise.muscleGroup}`,
      `Dificultad: ${exercise.difficulty}`,
      `Repeticiones: ${exercise.repetitions}`,
      "",
      "DESCRIPCION",
      "-".repeat(11),
      exercise.description,
      "",
      "INSTRUCCIONES",
      "-".repeat(13),
      exercise.instructions,
      "",
      "---",
      "Centro de Fisioterapia Integral",
      `Generado el: ${new Date().toLocaleDateString("es-AR")}`,
    ].join("\n")

    const blob = new Blob([content], { type: "text/plain;charset=utf-8" })
    const url = URL.createObjectURL(blob)
    const a = document.createElement("a")
    a.href = url
    a.download = `${exercise.name.replace(/\s+/g, "_")}.txt`
    a.click()
    URL.revokeObjectURL(url)
    toast.success("Ejercicio descargado")
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Biblioteca de ejercicios"
        description="Ejercicios para entregar a pacientes"
      >
        <Button onClick={() => setFormOpen(true)}>
          <Plus className="mr-2 h-4 w-4" />
          Nuevo ejercicio
        </Button>
      </PageHeader>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <SearchInput
          placeholder="Buscar ejercicio..."
          onSearch={handleSearch}
          className="sm:max-w-xs"
        />
        <Select value={categoryFilter} onValueChange={setCategoryFilter}>
          <SelectTrigger className="w-[180px]">
            <SelectValue placeholder="Categoria" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="todas">Todas las categorias</SelectItem>
            {categories.map((cat) => (
              <SelectItem key={cat} value={cat}>
                {cat}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={difficultyFilter} onValueChange={setDifficultyFilter}>
          <SelectTrigger className="w-[160px]">
            <SelectValue placeholder="Dificultad" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="todas">Todas</SelectItem>
            <SelectItem value="basico">Basico</SelectItem>
            <SelectItem value="intermedio">Intermedio</SelectItem>
            <SelectItem value="avanzado">Avanzado</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={Dumbbell}
          title="Sin ejercicios"
          description="No se encontraron ejercicios con los filtros aplicados."
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((exercise) => (
            <ExerciseCard
              key={exercise.id}
              exercise={exercise}
              onView={setViewExercise}
              onDownload={handleDownload}
            />
          ))}
        </div>
      )}

      <ExerciseForm
        open={formOpen}
        onOpenChange={setFormOpen}
        onSubmit={(data) => {
          addExercise(data)
          toast.success("Ejercicio creado correctamente")
        }}
      />

      {/* Exercise detail dialog */}
      <Dialog open={!!viewExercise} onOpenChange={(open) => !open && setViewExercise(null)}>
        <DialogContent className="sm:max-w-[550px] max-h-[85vh] overflow-y-auto">
          {viewExercise && (
            <>
              <DialogHeader>
                <DialogTitle>{viewExercise.name}</DialogTitle>
              </DialogHeader>
              <div className="flex flex-col gap-4">
                <div className="flex flex-wrap gap-2">
                  <Badge variant="outline">{viewExercise.category}</Badge>
                  <Badge variant="outline">{viewExercise.muscleGroup}</Badge>
                  <StatusBadge status={viewExercise.difficulty} />
                </div>
                <p className="text-sm text-muted-foreground">{viewExercise.description}</p>
                <Separator />
                <div>
                  <h4 className="text-sm font-semibold mb-2">Instrucciones</h4>
                  <div className="whitespace-pre-line text-sm text-muted-foreground leading-relaxed">
                    {viewExercise.instructions}
                  </div>
                </div>
                <Separator />
                <div>
                  <h4 className="text-sm font-semibold mb-1">Repeticiones / Duracion</h4>
                  <p className="text-sm text-muted-foreground">{viewExercise.repetitions}</p>
                </div>
                <Button onClick={() => handleDownload(viewExercise)} className="mt-2">
                  Descargar para paciente
                </Button>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}
