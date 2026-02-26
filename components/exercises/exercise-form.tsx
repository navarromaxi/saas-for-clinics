"use client"

import { useForm } from "react-hook-form"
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
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import type { Exercise } from "@/lib/types"

const exerciseSchema = z.object({
  name: z.string().min(1, "Ingrese el nombre del ejercicio"),
  description: z.string().min(1, "Ingrese una descripcion"),
  category: z.string().min(1, "Seleccione una categoria"),
  muscleGroup: z.string().min(1, "Ingrese el grupo muscular"),
  difficulty: z.enum(["basico", "intermedio", "avanzado"], {
    required_error: "Seleccione la dificultad",
  }),
  instructions: z.string().min(1, "Ingrese las instrucciones"),
  repetitions: z.string().min(1, "Ingrese las repeticiones"),
  videoUrl: z.string().url("Ingresa una URL valida").or(z.literal("")),
})

type ExerciseFormData = z.infer<typeof exerciseSchema>

interface ExerciseFormProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  initialExercise?: Exercise | null
  onSubmit: (data: ExerciseFormData) => void
}

const categories = [
  "Estiramiento",
  "Fortalecimiento",
  "Movilidad",
  "Propiocepcion",
  "Respiracion",
  "Funcional",
]

export function ExerciseForm({ open, onOpenChange, initialExercise, onSubmit }: ExerciseFormProps) {
  const form = useForm<ExerciseFormData>({
    resolver: zodResolver(exerciseSchema),
    defaultValues: {
      name: "",
      description: "",
      category: "",
      muscleGroup: "",
      difficulty: "basico",
      instructions: "",
      repetitions: "",
      videoUrl: "",
    },
  })

  const handleSubmit = (data: ExerciseFormData) => {
    onSubmit(data)
    form.reset()
    onOpenChange(false)
  }

  const syncFromExercise = (exercise: Exercise | null | undefined) => {
    if (!exercise) {
      form.reset({
        name: "",
        description: "",
        category: "",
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
      category: exercise.category,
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
          <form onSubmit={form.handleSubmit(handleSubmit)} className="flex flex-col gap-4">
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

            <div className="grid grid-cols-2 gap-4">
              <FormField
                control={form.control}
                name="category"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Categoria</FormLabel>
                    <Select onValueChange={field.onChange} defaultValue={field.value}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="Seleccionar" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {categories.map((cat) => (
                          <SelectItem key={cat} value={cat}>
                            {cat}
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
            </div>

            <div className="grid grid-cols-2 gap-4">
              <FormField
                control={form.control}
                name="difficulty"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Dificultad</FormLabel>
                    <Select onValueChange={field.onChange} defaultValue={field.value}>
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
            </div>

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
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  )
}
