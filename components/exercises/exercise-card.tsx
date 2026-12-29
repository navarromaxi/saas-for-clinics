"use client"

import { Dumbbell, Download, Eye, Pencil, PlayCircle, Trash2 } from "lucide-react"
import { Card, CardContent, CardFooter } from "@/components/ui/card"
import { Button } from "@/components/shared/async-button"
import { Badge } from "@/components/ui/badge"
import { StatusBadge } from "@/components/shared/status-badge"
import type { Exercise } from "@/lib/types"

interface ExerciseCardProps {
  exercise: Exercise
  onView: (exercise: Exercise) => void
  onDownload: (exercise: Exercise) => void
  onEdit: (exercise: Exercise) => void
  onDelete: (exercise: Exercise) => void | Promise<void>
}

export function ExerciseCard({ exercise, onView, onDownload, onEdit, onDelete }: ExerciseCardProps) {
  return (
    <Card className="flex flex-col hover:shadow-md transition-shadow">
      <CardContent className="flex-1 p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/10">
            <Dumbbell className="h-5 w-5 text-primary" />
          </div>
          <StatusBadge status={exercise.difficulty} />
        </div>
        <h3 className="mt-3 font-semibold text-foreground leading-tight text-balance">
          {exercise.name}
        </h3>
        <p className="mt-1.5 text-sm text-muted-foreground line-clamp-2">
          {exercise.description}
        </p>
        <div className="mt-3 flex flex-wrap gap-1.5">
          <Badge variant="outline" className="text-xs">
            {exercise.category}
          </Badge>
          {exercise.subcategory && (
            <Badge variant="secondary" className="text-xs">
              {exercise.subcategory}
            </Badge>
          )}
          <Badge variant="outline" className="text-xs">
            {exercise.muscleGroup}
          </Badge>
        </div>
        <p className="mt-2 text-xs text-muted-foreground">
          {exercise.repetitions}
        </p>
      </CardContent>
      <CardFooter className="flex flex-wrap gap-2 border-t px-5 py-3">
        <Button variant="ghost" size="sm" className="flex-1" onClick={() => onView(exercise)}>
          <Eye className="mr-1.5 h-3.5 w-3.5" />
          Ver detalle
        </Button>
        <Button variant="ghost" size="sm" className="flex-1" onClick={() => onEdit(exercise)}>
          <Pencil className="mr-1.5 h-3.5 w-3.5" />
          Editar
        </Button>
        <Button variant="ghost" size="sm" className="flex-1" onClick={() => onDownload(exercise)}>
          <Download className="mr-1.5 h-3.5 w-3.5" />
          Descargar
        </Button>
        <Button variant="ghost" size="sm" className="flex-1 text-destructive hover:text-destructive" onClick={async () => await onDelete(exercise)}>
          <Trash2 className="mr-1.5 h-3.5 w-3.5" />
          Eliminar
        </Button>
        {exercise.videoUrl && (
          <Button asChild variant="ghost" size="sm" className="flex-1">
            <a href={exercise.videoUrl} target="_blank" rel="noreferrer">
              <PlayCircle className="mr-1.5 h-3.5 w-3.5" />
              Video
            </a>
          </Button>
        )}
      </CardFooter>
    </Card>
  )
}
