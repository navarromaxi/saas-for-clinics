"use client"

import { useResettableState } from "@/hooks/use-resettable-state"

import { useState, useMemo, useCallback } from "react"
import { Download, Plus, Dumbbell } from "lucide-react"
import { Button } from "@/components/shared/async-button"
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
import { RoutineCard } from "@/components/exercises/routine-card"
import { RoutineForm } from "@/components/exercises/routine-form"
import { EmptyState } from "@/components/shared/empty-state"
import { SpecialtyLockedState } from "@/components/shared/specialty-locked-state"
import { useClinic } from "@/lib/store"
import { toast } from "sonner"
import type { Exercise, Routine } from "@/lib/types"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { downloadExcelWorkbook } from "@/lib/excel"
import { getClinicSpecialtyConfig } from "@/lib/clinic-specialties"

export default function EjerciciosPage() {
  const PAGE_SIZE = 12
  const {
    clinic,
    exercises,
    exerciseCategories,
    routines,
    addExercise,
    updateExercise,
    deleteExercise,
    addRoutine,
    updateRoutine,
    deleteRoutine,
  } = useClinic()
  const [exerciseFormOpen, setExerciseFormOpen] = useState(false)
  const [routineFormOpen, setRoutineFormOpen] = useState(false)
  const [editingExercise, setEditingExercise] = useState<Exercise | null>(null)
  const [editingRoutine, setEditingRoutine] = useState<Routine | null>(null)
  const [viewExercise, setViewExercise] = useState<Exercise | null>(null)
  const [activeTab, setActiveTab] = useState<"exercises" | "routines">("exercises")
  const [search, setSearch] = useState("")
  const [categoryFilter, setCategoryFilter] = useState<string>("todas")
  const [difficultyFilter, setDifficultyFilter] = useState<string>("todas")
  const [visibleExerciseCount, setVisibleExerciseCount] = useResettableState(JSON.stringify([search, categoryFilter, difficultyFilter]), PAGE_SIZE)
  const [visibleRoutineCount, setVisibleRoutineCount] = useResettableState(JSON.stringify([search, difficultyFilter]), PAGE_SIZE)



  const handleSearch = useCallback((value: string) => {
    setSearch(value)
  }, [])

  const categories = useMemo(
    () => {
      const configured = exerciseCategories
        .filter((category) => category.isActive)
        .map((category) => category.name)
      const existing = exercises.map((exercise) => exercise.category)
      return [...new Set([...configured, ...existing])].sort((a, b) => a.localeCompare(b))
    },
    [exerciseCategories, exercises]
  )

  const filtered = useMemo(() => {
    let result = [...exercises]

    if (search) {
      const q = search.toLowerCase()
      result = result.filter(
        (e) =>
          e.name.toLowerCase().includes(q) ||
          e.muscleGroup.toLowerCase().includes(q) ||
          e.category.toLowerCase().includes(q) ||
          (e.subcategory ?? "").toLowerCase().includes(q)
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

  const filteredRoutines = useMemo(() => {
    let result = [...routines]
    if (search) {
      const q = search.toLowerCase()
      result = result.filter((routine) => {
        const names = routine.exerciseItems
          .map((item) => exercises.find((exercise) => exercise.id === item.exerciseId)?.name || "")
          .join(" ")
          .toLowerCase()
        return (
          routine.name.toLowerCase().includes(q) ||
          routine.goal.toLowerCase().includes(q) ||
          names.includes(q)
        )
      })
    }

    if (difficultyFilter !== "todas") {
      result = result.filter((routine) => routine.difficulty === difficultyFilter)
    }
    return result
  }, [routines, exercises, search, difficultyFilter])

  const visibleExercises = filtered.slice(0, visibleExerciseCount)
  const visibleRoutines = filteredRoutines.slice(0, visibleRoutineCount)

  

  

  if (clinic.clinicType !== "physio") {
    const specialty = getClinicSpecialtyConfig(clinic.clinicType)
    return (
      <div className="flex flex-col gap-6">
        <PageHeader
          title="Biblioteca de ejercicios"
          description="Este módulo se mantiene exclusivo para el circuito clínico de fisioterapia."
        />
        <SpecialtyLockedState
          title={`Biblioteca de ejercicios no disponible para ${specialty.label.toLowerCase()}`}
          description="La clínica ya usa la experiencia multiespecialidad, pero este módulo seguirá visible solo en fisioterapia hasta que agreguemos los equivalentes clínicos de cada rubro."
        />
      </div>
    )
  }

  const getRoutineExerciseRows = (routine: Routine) => {
    return routine.exerciseItems.map((item) => {
      const found = exercises.find((exercise) => exercise.id === item.exerciseId)
      return {
        name: found?.name || `Ejercicio ${item.exerciseId}`,
        repetitions: found?.repetitions || "",
        instructions: found?.instructions || "",
        videoUrl: item.videoUrl || found?.videoUrl || "",
      }
    })
  }

  const exportExercisesExcel = (rows: Exercise[]) => {
    downloadExcelWorkbook("ejercicios_forclinics.xls", [{
      name: "Ejercicios",
      headers: ["Nombre", "Categoria", "Subcategoria", "Grupo muscular", "Dificultad", "Repeticiones", "Descripcion", "Detalle", "Instrucciones", "Video"],
      rows: rows.map((exercise) => [
        exercise.name,
        exercise.category,
        exercise.subcategory || "",
        exercise.muscleGroup,
        exercise.difficulty,
        exercise.repetitions,
        exercise.description,
        exercise.detail || "",
        exercise.instructions,
        exercise.videoUrl || "",
      ]),
    }])
  }

  const exportRoutineExcel = (routine: Routine) => {
    const rows = getRoutineExerciseRows(routine)
    downloadExcelWorkbook(`rutina_${routine.name.replace(/\s+/g, "_")}.xls`, [{
      name: "Rutina",
      headers: ["Rutina", "Objetivo", "Dificultad", "Orden", "Ejercicio", "Repeticiones / Duracion", "Instrucciones", "Dosificacion", "Video"],
      rows: routine.exerciseItems.map((item, index) => [
        routine.name,
        routine.goal,
        routine.difficulty,
        item.order || index + 1,
        rows[index]?.name || item.exerciseId,
        rows[index]?.repetitions || "",
        rows[index]?.instructions || "",
        item.prescription || "",
        item.videoUrl || rows[index]?.videoUrl || "",
      ]),
    }])
  }

  const exportRoutinesExcel = (rows: Routine[]) => {
    downloadExcelWorkbook("rutinas_forclinics.xls", [{
      name: "Rutinas",
      headers: ["Nombre", "Objetivo", "Dificultad", "Descripcion", "Cantidad ejercicios", "Ejercicios", "Videos"],
      rows: rows.map((routine) => {
        const routineRows = getRoutineExerciseRows(routine)
        return [
          routine.name,
          routine.goal,
          routine.difficulty,
          routine.description,
          routine.exerciseItems.length,
          routineRows.map((item) => item.name).join(" | "),
          routineRows.map((item) => item.videoUrl || "").filter(Boolean).join(" | "),
        ]
      }),
    }])
  }

  const handleDownloadExercise = (exercise: Exercise) => {
    exportExercisesExcel([exercise])
    toast.success("Ejercicio exportado a Excel")
  }

  const handleDeleteExercise = async (exercise: Exercise) => {
    if (!window.confirm(`¿Eliminar el ejercicio "${exercise.name}"? Esta acción no se puede deshacer.`)) return
    await deleteExercise(exercise.id)
    toast.success("Ejercicio eliminado correctamente")
  }

  const handleDeleteRoutine = async (routine: Routine) => {
    const confirmed = window.confirm(`Eliminar rutina "${routine.name}"?`)
    if (!confirmed) return
    await deleteRoutine(routine.id)
    toast.success("Rutina eliminada correctamente")
  }

  const handleDuplicateRoutine = async (routine: Routine) => {
    await addRoutine({
      name: `${routine.name} (copia)`,
      description: routine.description,
      goal: routine.goal,
      difficulty: routine.difficulty,
        exerciseItems: routine.exerciseItems.map((item, index) => ({
          exerciseId: item.exerciseId,
          order: index + 1,
          prescription: item.prescription,
          videoUrl: item.videoUrl,
        })),
      })
    toast.success("Rutina duplicada correctamente")
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Biblioteca de ejercicios"
        description="Gestiona ejercicios individuales y rutinas de ejercicios"
      >
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" onClick={() => activeTab === "exercises" ? exportExercisesExcel(filtered) : exportRoutinesExcel(filteredRoutines)}>
            <Download className="mr-2 h-4 w-4" />
            Descargar {activeTab === "exercises" ? "ejercicios" : "rutinas"}
          </Button>
          <Button onClick={() => activeTab === "exercises" ? setExerciseFormOpen(true) : setRoutineFormOpen(true)}>
            <Plus className="mr-2 h-4 w-4" />
            {activeTab === "exercises" ? "Nuevo ejercicio" : "Nueva rutina"}
          </Button>
        </div>
      </PageHeader>

      <Tabs value={activeTab} onValueChange={(value) => setActiveTab(value as "exercises" | "routines")}>
        <TabsList>
          <TabsTrigger value="exercises">Ejercicios ({exercises.length})</TabsTrigger>
          <TabsTrigger value="routines">Rutinas ({routines.length})</TabsTrigger>
        </TabsList>
      </Tabs>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <SearchInput
          placeholder={activeTab === "exercises" ? "Buscar ejercicio..." : "Buscar rutina..."}
          onSearch={handleSearch}
          className="sm:max-w-xs"
        />
        {activeTab === "exercises" && (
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
        )}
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

      {activeTab === "exercises" && filtered.length === 0 && (
        <EmptyState
          icon={Dumbbell}
          title="Sin ejercicios"
          description="No se encontraron ejercicios con los filtros aplicados."
        />
      )}

      {activeTab === "exercises" && filtered.length > 0 && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {visibleExercises.map((exercise) => (
            <ExerciseCard
              key={exercise.id}
              exercise={exercise}
              onView={setViewExercise}
              onDownload={handleDownloadExercise}
              onEdit={(exercise) => {
                setEditingExercise(exercise)
                setExerciseFormOpen(true)
              }}
              onDelete={handleDeleteExercise}
            />
          ))}
        </div>
      )}

      {activeTab === "exercises" && (filtered.length > visibleExercises.length || visibleExerciseCount > PAGE_SIZE) && (
        <div className="flex justify-center gap-2">
          {visibleExerciseCount > PAGE_SIZE && <Button variant="outline" onClick={() => setVisibleExerciseCount((prev) => Math.max(PAGE_SIZE, prev - PAGE_SIZE))}>Mostrar 12 menos</Button>}
          {filtered.length > visibleExercises.length && <Button variant="outline" onClick={() => setVisibleExerciseCount((prev) => prev + PAGE_SIZE)}>Cargar 12 más</Button>}
        </div>
      )}

      {activeTab === "routines" && filteredRoutines.length === 0 && (
        <EmptyState
          icon={Dumbbell}
          title="Sin rutinas"
          description="No se encontraron rutinas con los filtros aplicados."
        />
      )}

      {activeTab === "routines" && filteredRoutines.length > 0 && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {visibleRoutines.map((routine) => (
            <RoutineCard
              key={routine.id}
              routine={routine}
              exerciseRows={getRoutineExerciseRows(routine)}
              onDownload={exportRoutineExcel}
              onEdit={(routine) => {
                setEditingRoutine(routine)
                setRoutineFormOpen(true)
              }}
              onDelete={handleDeleteRoutine}
              onDuplicate={handleDuplicateRoutine}
            />
          ))}
        </div>
      )}

      {activeTab === "routines" && (filteredRoutines.length > visibleRoutines.length || visibleRoutineCount > PAGE_SIZE) && (
        <div className="flex justify-center gap-2">
          {visibleRoutineCount > PAGE_SIZE && <Button variant="outline" onClick={() => setVisibleRoutineCount((prev) => Math.max(PAGE_SIZE, prev - PAGE_SIZE))}>Mostrar 12 menos</Button>}
          {filteredRoutines.length > visibleRoutines.length && <Button variant="outline" onClick={() => setVisibleRoutineCount((prev) => prev + PAGE_SIZE)}>Cargar 12 más</Button>}
        </div>
      )}

      <ExerciseForm
        open={exerciseFormOpen}
        onOpenChange={(open) => {
          setExerciseFormOpen(open)
          if (!open) setEditingExercise(null)
        }}
        initialExercise={editingExercise}
        onSubmit={async (data) => {
          if (editingExercise) {
            await updateExercise(editingExercise.id, data)
            toast.success("Ejercicio actualizado correctamente")
            setEditingExercise(null)
            return
          }
          await addExercise(data)
          toast.success("Ejercicio creado correctamente")
        }}
      />
      <RoutineForm
        open={routineFormOpen}
        onOpenChange={(open) => {
          setRoutineFormOpen(open)
          if (!open) setEditingRoutine(null)
        }}
        exercises={exercises}
        initialRoutine={editingRoutine}
        onSubmit={async (data) => {
          if (editingRoutine) {
            await updateRoutine(editingRoutine.id, data)
            toast.success("Rutina actualizada correctamente")
            setEditingRoutine(null)
            return
          }
          await addRoutine(data)
          toast.success("Rutina creada correctamente")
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
                {viewExercise.subcategory && <Badge variant="secondary">{viewExercise.subcategory}</Badge>}
                <Badge variant="outline">{viewExercise.muscleGroup}</Badge>
                <StatusBadge status={viewExercise.difficulty} />
              </div>
              {viewExercise.videoUrl && (
                <a
                  href={viewExercise.videoUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="text-sm text-primary hover:underline"
                >
                  Ver video del ejercicio
                </a>
              )}
              <p className="text-sm text-muted-foreground">{viewExercise.description}</p>
              {viewExercise.detail && (
                <div className="rounded-lg border bg-muted/30 p-3 text-sm text-muted-foreground">
                  <span className="font-semibold text-foreground">Detalle: </span>
                  {viewExercise.detail}
                </div>
              )}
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
                <Button onClick={() => handleDownloadExercise(viewExercise)} className="mt-2">
                  Descargar en Excel
                </Button>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}
