"use client"

import { useCallback } from "react"
import type { Dispatch, SetStateAction } from "react"
import { assertPersistedId } from "../mutation-feedback"
import type { Exercise, ExerciseCategory, ExerciseSubcategory, Routine, Clinic } from "../types"
import { createExerciseInSupabase, deleteExerciseInSupabase, updateExerciseInSupabase } from "../supabase/exercises"
import { createExerciseCategoryInSupabase, createExerciseSubcategoryInSupabase, updateExerciseCategoryInSupabase, updateExerciseSubcategoryInSupabase } from "../supabase/exercise-taxonomy"
import { createRoutineInSupabase, deleteRoutineInSupabase, updateRoutineInSupabase } from "../supabase/routines"
import { generateId } from "./helpers"

export function useExerciseActions({ supabaseEnabled, clinic, setExercises, setExerciseCategories, setExerciseSubcategories, setRoutines }: {
  supabaseEnabled: boolean
  clinic: Clinic
  setExercises: Dispatch<SetStateAction<Exercise[]>>
  setExerciseCategories: Dispatch<SetStateAction<ExerciseCategory[]>>
  setExerciseSubcategories: Dispatch<SetStateAction<ExerciseSubcategory[]>>
  setRoutines: Dispatch<SetStateAction<Routine[]>>
}) {
  // Exercises
  const addExercise = useCallback(async (data: Omit<Exercise, "id" | "clinicId">) => {
    const exercise: Exercise = supabaseEnabled ? await createExerciseInSupabase(clinic.id, data) : { ...data, id: generateId("ex"), clinicId: clinic.id }
    setExercises(prev => [...prev, exercise])

    return exercise
  }, [clinic.id, supabaseEnabled, setExercises])

  const updateExercise = useCallback(async (id: string, data: Partial<Exercise>) => {
    if (supabaseEnabled) {
      assertPersistedId(id)
      await updateExerciseInSupabase(id, data)
    }
    setExercises(prev => prev.map(e => e.id === id ? { ...e, ...data } : e))

  }, [supabaseEnabled, setExercises])

  const deleteExercise = useCallback(async (id: string) => {
    if (supabaseEnabled) {
      assertPersistedId(id)
      await deleteExerciseInSupabase(id)
    }
    setExercises(prev => prev.filter(e => e.id !== id))

  }, [supabaseEnabled, setExercises])

  const addExerciseCategory = useCallback(async (data: Omit<ExerciseCategory, "id" | "clinicId">) => {
    const category: ExerciseCategory = supabaseEnabled ? await createExerciseCategoryInSupabase(clinic.id, data) : { ...data, id: generateId("ecat"), clinicId: clinic.id }
    setExerciseCategories((prev) => [...prev, category].sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name)))

    return category
  }, [clinic.id, supabaseEnabled, setExerciseCategories])

  const updateExerciseCategory = useCallback(async (id: string, data: Partial<ExerciseCategory>) => {
    if (supabaseEnabled) {
      assertPersistedId(id)
      await updateExerciseCategoryInSupabase(id, data)
    }
    setExerciseCategories((prev) =>
      prev
        .map((category) => (category.id === id ? { ...category, ...data } : category))
        .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name)),
    )

  }, [supabaseEnabled, setExerciseCategories])

  const addExerciseSubcategory = useCallback(async (data: Omit<ExerciseSubcategory, "id" | "clinicId">) => {
    const subcategory: ExerciseSubcategory = supabaseEnabled ? await createExerciseSubcategoryInSupabase(clinic.id, data) : { ...data, id: generateId("esub"), clinicId: clinic.id }
    setExerciseSubcategories((prev) => [...prev, subcategory].sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name)))

    return subcategory
  }, [clinic.id, supabaseEnabled, setExerciseSubcategories])

  const updateExerciseSubcategory = useCallback(async (id: string, data: Partial<ExerciseSubcategory>) => {
    if (supabaseEnabled) {
      assertPersistedId(id)
      await updateExerciseSubcategoryInSupabase(id, data)
    }
    setExerciseSubcategories((prev) =>
      prev
        .map((subcategory) => (subcategory.id === id ? { ...subcategory, ...data } : subcategory))
        .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name)),
    )

  }, [supabaseEnabled, setExerciseSubcategories])

  // Routines
  const addRoutine = useCallback(async (data: Omit<Routine, "id" | "clinicId" | "createdAt" | "updatedAt">) => {
    const now = new Date().toISOString().split("T")[0]
    const routine: Routine = supabaseEnabled ? await createRoutineInSupabase(clinic.id, data) : { ...data, id: generateId("rt"), clinicId: clinic.id, createdAt: now, updatedAt: now }
    setRoutines(prev => [routine, ...prev])

    return routine
  }, [clinic.id, supabaseEnabled, setRoutines])

  const updateRoutine = useCallback(async (id: string, data: Partial<Routine>) => {
    const now = new Date().toISOString().split("T")[0]
    if (supabaseEnabled) {
      assertPersistedId(id)
      await updateRoutineInSupabase(id, data)
    }
    setRoutines(prev => prev.map(r => r.id === id ? { ...r, ...data, updatedAt: now } : r))

  }, [supabaseEnabled, setRoutines])

  const deleteRoutine = useCallback(async (id: string) => {
    if (supabaseEnabled) {
      assertPersistedId(id)
      await deleteRoutineInSupabase(id)
    }
    setRoutines(prev => prev.filter(r => r.id !== id))

  }, [supabaseEnabled, setRoutines])

  return { addExercise, updateExercise, deleteExercise, addExerciseCategory, updateExerciseCategory, addExerciseSubcategory, updateExerciseSubcategory, addRoutine, updateRoutine, deleteRoutine }
}
