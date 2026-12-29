"use client"

import type { Exercise, Routine } from "@/lib/types"
import { ModernRoutineForm } from "@/components/exercises/modern-routine-form"

type RoutineCreateData = Omit<Routine, "id" | "clinicId" | "createdAt" | "updatedAt">

interface RoutineFormProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  exercises: Exercise[]
  initialRoutine?: Routine | null
  onSubmit: (data: RoutineCreateData) => void | Promise<void>
}

export function RoutineForm(props: RoutineFormProps) {
  return <ModernRoutineForm {...props} />
}
