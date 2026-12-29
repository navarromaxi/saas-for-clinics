"use client"

import { ClipboardList, Copy, Download, Pencil, Trash2 } from "lucide-react"
import { Card, CardContent, CardFooter } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/shared/async-button"
import { StatusBadge } from "@/components/shared/status-badge"
import type { Routine } from "@/lib/types"

interface RoutineCardProps {
  routine: Routine
  exerciseRows: Array<{ name: string; videoUrl?: string }>
  onDownload: (routine: Routine) => void
  onEdit: (routine: Routine) => void
  onDelete: (routine: Routine) => void | Promise<void>
  onDuplicate: (routine: Routine) => void
}

export function RoutineCard({ routine, exerciseRows, onDownload, onEdit, onDelete, onDuplicate }: RoutineCardProps) {
  return (
    <Card className="flex flex-col hover:shadow-md transition-shadow">
      <CardContent className="flex-1 p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/10">
            <ClipboardList className="h-5 w-5 text-primary" />
          </div>
          <StatusBadge status={routine.difficulty} />
        </div>

        <h3 className="mt-3 font-semibold text-foreground">{routine.name}</h3>
        <p className="mt-1 text-sm text-muted-foreground line-clamp-2">{routine.description || "Sin descripcion"}</p>
        <p className="mt-2 text-xs text-muted-foreground">Objetivo: {routine.goal || "No definido"}</p>

        <div className="mt-3 flex flex-wrap gap-1.5">
          <Badge variant="outline">{routine.exerciseItems.length} ejercicios</Badge>
          {exerciseRows.slice(0, 2).map((item) => (
            <Badge key={item.name} variant="secondary" className="text-xs">{item.name}</Badge>
          ))}
          {exerciseRows.length > 2 && <Badge variant="secondary" className="text-xs">+{exerciseRows.length - 2}</Badge>}
        </div>

        {exerciseRows.some((item) => Boolean(item.videoUrl)) && (
          <div className="mt-2 flex flex-col gap-1">
            {exerciseRows
              .filter((item) => Boolean(item.videoUrl))
              .slice(0, 3)
              .map((item, index) => (
                <a
                  key={`${routine.id}-${index}`}
                  href={item.videoUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="text-xs text-primary hover:underline"
                >
                  Video: {item.name}
                </a>
              ))}
          </div>
        )}
      </CardContent>
      <CardFooter className="border-t px-5 py-3 flex flex-wrap gap-2">
        <Button variant="ghost" size="sm" className="flex-1" onClick={() => onEdit(routine)}>
          <Pencil className="mr-1.5 h-3.5 w-3.5" />
          Editar
        </Button>
        <Button variant="ghost" size="sm" className="flex-1" onClick={() => onDuplicate(routine)}>
          <Copy className="mr-1.5 h-3.5 w-3.5" />
          Duplicar
        </Button>
        <Button variant="ghost" size="sm" className="flex-1" onClick={() => onDownload(routine)}>
          <Download className="mr-1.5 h-3.5 w-3.5" />
          Excel
        </Button>
        <Button variant="ghost" size="sm" className="flex-1 text-destructive" onClick={async () => await onDelete(routine)}>
          <Trash2 className="mr-1.5 h-3.5 w-3.5" />
          Eliminar
        </Button>
      </CardFooter>
    </Card>
  )
}
