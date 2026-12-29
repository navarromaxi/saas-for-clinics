"use client"

import { AsyncForm } from "@/components/shared/async-form"
import { useMemo } from "react"
import { useForm, useWatch } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { z } from "zod"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Button } from "@/components/shared/async-button"
import { Textarea } from "@/components/ui/textarea"
import { useClinic } from "@/lib/store"
import type { Exercise } from "@/lib/types"

const NO_SUBCATEGORY = "__none__"

const exerciseSchema = z.object({
  name: z.string().min(1, "Ingrese el nombre del ejercicio"),
  description: z.string().min(1, "Ingrese una descripcion"),
  detail: z.string().optional(),
  category: z.string().min(1, "Seleccione una categoria"),
  subcategory: z.string().optional(),
  muscleGroup: z.string().min(1, "Ingrese el grupo muscular"),
  difficulty: z.enum(["basico", "intermedio", "avanzado"], {
    required_error: "Seleccione la dificultad",
  }),
  instructions: z.string().optional(),
  repetitions: z.string().min(1, "Ingrese las repeticiones"),
  videoUrl: z.string().url("Ingresa una URL valida").or(z.literal("")),
})

type ExerciseFormData = z.infer<typeof exerciseSchema>
type ExerciseSubmitData = Omit<Exercise, "id" | "clinicId">

interface ExerciseFormProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  initialExercise?: Exercise | null
  onSubmit: (data: ExerciseSubmitData) => void | Promise<void>
}

export function ExerciseForm({ open, onOpenChange, initialExercise, onSubmit }: ExerciseFormProps) {
  const { exerciseCategories, exerciseSubcategories } = useClinic()
  const form = useForm<ExerciseFormData>({
    resolver: zodResolver(exerciseSchema),
    defaultValues: {
      name: "",
      description: "",
      detail: "",
      category: "",
      subcategory: "",
      muscleGroup: "",
      difficulty: "basico",
      instructions: "",
      repetitions: "",
      videoUrl: "",
    },
  })
  const watchedformCategory = useWatch({ control: form.control, name: "category" })

  const selectedCategory = watchedformCategory

  const categoryOptions = useMemo(() => {
    const activeCategories = exerciseCategories
      .filter((category) => category.isActive)
      .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name))

    if (initialExercise?.category && !activeCategories.some((category) => category.name === initialExercise.category)) {
      return [
        ...activeCategories,
        {
          id: `legacy-category-${initialExercise.category}`,
          clinicId: initialExercise.clinicId,
          name: initialExercise.category,
          sortOrder: 9999,
          isActive: false,
        },
      ]
    }

    return activeCategories
  }, [exerciseCategories, initialExercise])

  const selectedCategoryRecord = useMemo(
    () => categoryOptions.find((category) => category.name === selectedCategory),
    [categoryOptions, selectedCategory],
  )

  const subcategoryOptions = useMemo(() => {
    if (!selectedCategoryRecord) {
      if (!initialExercise?.subcategory) return []
      return [{
        id: `legacy-subcategory-${initialExercise.subcategory}`,
        clinicId: initialExercise.clinicId,
        categoryId: "",
        name: initialExercise.subcategory,
        sortOrder: 9999,
        isActive: false,
      }]
    }

    const matchingSubcategories = exerciseSubcategories
      .filter((subcategory) => subcategory.categoryId === selectedCategoryRecord.id && subcategory.isActive)
      .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name))

    const currentSubcategory = form.getValues("subcategory")
    if (currentSubcategory && !matchingSubcategories.some((subcategory) => subcategory.name === currentSubcategory)) {
      return [
        ...matchingSubcategories,
        {
          id: `legacy-subcategory-${currentSubcategory}`,
          clinicId: selectedCategoryRecord.clinicId,
          categoryId: selectedCategoryRecord.id,
          name: currentSubcategory,
          sortOrder: 9999,
          isActive: false,
        },
      ]
    }

    return matchingSubcategories
  }, [exerciseSubcategories, form, initialExercise, selectedCategoryRecord])

  const handleSubmit = async (data: ExerciseFormData) => {
    await onSubmit({
      name: data.name,
      description: data.description,
      detail: data.detail || "",
      category: data.category,
      subcategory: data.subcategory || "",
      muscleGroup: data.muscleGroup,
      difficulty: data.difficulty,
      instructions: data.instructions || "",
      repetitions: data.repetitions,
      videoUrl: data.videoUrl,
    })
    form.reset()
    onOpenChange(false)
  }

  const syncFromExercise = (exercise: Exercise | null | undefined) => {
    if (!exercise) {
      form.reset({
        name: "",
        description: "",
        detail: "",
        category: "",
        subcategory: "",
        muscleGroup: "",
        difficulty: "basico",
        instructions: "",
        repetitions: "",
        videoUrl: "",
      })
      return
    }

    form.reset({
      name: exercise.name,
      description: exercise.description,
      detail: exercise.detail ?? "",
      category: exercise.category,
      subcategory: exercise.subcategory ?? "",
      muscleGroup: exercise.muscleGroup,
      difficulty: exercise.difficulty,
      instructions: exercise.instructions,
      repetitions: exercise.repetitions,
      videoUrl: exercise.videoUrl ?? "",
    })
  }

  const handleDialogChange = (nextOpen: boolean) => {
    if (nextOpen) {
      syncFromExercise(initialExercise)
    }
    if (!nextOpen && !initialExercise) {
      syncFromExercise(null)
    }
    onOpenChange(nextOpen)
  }

  return (
    <Dialog open={open} onOpenChange={handleDialogChange}>
      <DialogContent className="sm:max-w-[550px] max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{initialExercise ? "Editar ejercicio" : "Nuevo ejercicio"}</DialogTitle>
        </DialogHeader>
        <Form {...form}>
          <AsyncForm onSubmit={form.handleSubmit(handleSubmit)} className="flex flex-col gap-4">
            <FormField
              control={form.control}
              name="name"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Nombre del ejercicio</FormLabel>
                  <FormControl>
                    <Input placeholder="Ej: Estiramiento lumbar en decubito" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="description"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Descripcion</FormLabel>
                  <FormControl>
                    <Textarea rows={2} placeholder="Breve descripcion del ejercicio..." {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="detail"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Detalle</FormLabel>
                  <FormControl>
                    <Textarea rows={2} placeholder="Detalle libre para aclaraciones, contexto o recomendaciones..." {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <div className="grid gap-4 sm:grid-cols-2">
              <FormField
                control={form.control}
                name="category"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Categoria</FormLabel>
                    <Select
                      value={field.value}
                      onValueChange={(value) => {
                        field.onChange(value)
                        form.setValue("subcategory", "")
                      }}
                    >
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="Seleccionar" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {categoryOptions.map((category) => (
                          <SelectItem key={category.id} value={category.name}>
                            {category.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="subcategory"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Subcategoria</FormLabel>
                    <Select
                      value={field.value || NO_SUBCATEGORY}
                      onValueChange={(value) => field.onChange(value === NO_SUBCATEGORY ? "" : value)}
                      disabled={!selectedCategory}
                    >
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder={selectedCategory ? "Seleccionar" : "Primero elige categoria"} />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value={NO_SUBCATEGORY}>Sin subcategoria</SelectItem>
                        {subcategoryOptions.map((subcategory) => (
                          <SelectItem key={subcategory.id} value={subcategory.name}>
                            {subcategory.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <FormField
                control={form.control}
                name="muscleGroup"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Grupo muscular</FormLabel>
                    <FormControl>
                      <Input placeholder="Ej: Lumbar, Hombro..." {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="difficulty"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Dificultad</FormLabel>
                    <Select value={field.value} onValueChange={field.onChange}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value="basico">Basico</SelectItem>
                        <SelectItem value="intermedio">Intermedio</SelectItem>
                        <SelectItem value="avanzado">Avanzado</SelectItem>
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <FormField
              control={form.control}
              name="repetitions"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Repeticiones</FormLabel>
                  <FormControl>
                    <Input placeholder="Ej: 3 series x 15 rep" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="instructions"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Instrucciones</FormLabel>
                  <FormControl>
                    <Textarea
                      rows={5}
                      placeholder={"1. Primer paso del ejercicio\n2. Segundo paso\n3. Tercer paso..."}
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="videoUrl"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Link de video (opcional)</FormLabel>
                  <FormControl>
                    <Input placeholder="https://youtube.com/..." {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => handleDialogChange(false)}>
                Cancelar
              </Button>
              <Button type="submit">{initialExercise ? "Guardar cambios" : "Guardar ejercicio"}</Button>
            </div>
          </AsyncForm>
        </Form>
      </DialogContent>
    </Dialog>
  )
}
