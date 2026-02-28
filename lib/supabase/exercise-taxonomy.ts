import type { ExerciseCategory, ExerciseSubcategory } from "@/lib/types"
import { getSupabaseClient } from "./client"

type ExerciseCategoryRow = {
  id: string
  clinic_id: string
  name: string
  sort_order: number | null
  is_active: boolean | null
}

type ExerciseSubcategoryRow = {
  id: string
  clinic_id: string
  category_id: string
  name: string
  sort_order: number | null
  is_active: boolean | null
}

function mapCategoryRow(row: ExerciseCategoryRow): ExerciseCategory {
  return {
    id: row.id,
    clinicId: row.clinic_id,
    name: row.name,
    sortOrder: row.sort_order ?? 0,
    isActive: row.is_active ?? true,
  }
}

function mapSubcategoryRow(row: ExerciseSubcategoryRow): ExerciseSubcategory {
  return {
    id: row.id,
    clinicId: row.clinic_id,
    categoryId: row.category_id,
    name: row.name,
    sortOrder: row.sort_order ?? 0,
    isActive: row.is_active ?? true,
  }
}

function isMissingRelationError(error: { code?: string; message?: string } | null | undefined) {
  return error?.code === "PGRST205" || /Could not find the table|relation .* does not exist/i.test(error?.message ?? "")
}

export async function fetchExerciseCategoriesFromSupabase(clinicId: string): Promise<ExerciseCategory[]> {
  const supabase = getSupabaseClient() as any
  const { data, error } = await supabase
    .from("exercise_categories")
    .select("*")
    .eq("clinic_id", clinicId)
    .order("sort_order", { ascending: true })
    .order("name", { ascending: true })

  if (error) {
    if (isMissingRelationError(error)) return []
    throw error
  }

  return (data ?? []).map((row: ExerciseCategoryRow) => mapCategoryRow(row))
}

export async function fetchExerciseSubcategoriesFromSupabase(clinicId: string): Promise<ExerciseSubcategory[]> {
  const supabase = getSupabaseClient() as any
  const { data, error } = await supabase
    .from("exercise_subcategories")
    .select("*")
    .eq("clinic_id", clinicId)
    .order("sort_order", { ascending: true })
    .order("name", { ascending: true })

  if (error) {
    if (isMissingRelationError(error)) return []
    throw error
  }

  return (data ?? []).map((row: ExerciseSubcategoryRow) => mapSubcategoryRow(row))
}

export async function ensureDefaultExerciseTaxonomyInSupabase(
  clinicId: string,
  defaultCategories: ExerciseCategory[],
  defaultSubcategories: ExerciseSubcategory[],
): Promise<{ categories: ExerciseCategory[]; subcategories: ExerciseSubcategory[] }> {
  const supabase = getSupabaseClient() as any
  const existingCategories = await fetchExerciseCategoriesFromSupabase(clinicId)

  if (existingCategories.length === 0) {
    try {
      const { data, error } = await supabase
        .from("exercise_categories")
        .insert(
          defaultCategories.map((category) => ({
            clinic_id: clinicId,
            name: category.name,
            sort_order: category.sortOrder,
            is_active: category.isActive,
          })),
        )
        .select("*")

      if (error) throw error

      const insertedCategories = (data ?? []).map((row: ExerciseCategoryRow) => mapCategoryRow(row))
      const categoryIdByName = new Map(insertedCategories.map((category: ExerciseCategory) => [category.name, category.id]))

      if (defaultSubcategories.length > 0) {
        const categoryNameByDefaultId = new Map(defaultCategories.map((category) => [category.id, category.name]))
        const subcategoryPayload = defaultSubcategories
          .map((subcategory) => {
            const categoryName = categoryNameByDefaultId.get(subcategory.categoryId)
            const categoryId = categoryName ? categoryIdByName.get(categoryName) : undefined
            if (!categoryId) return null

            return {
              clinic_id: clinicId,
              category_id: categoryId,
              name: subcategory.name,
              sort_order: subcategory.sortOrder,
              is_active: subcategory.isActive,
            }
          })
          .filter(Boolean)

        if (subcategoryPayload.length > 0) {
          const { error: subcategoryError } = await supabase.from("exercise_subcategories").insert(subcategoryPayload)
          if (subcategoryError) throw subcategoryError
        }
      }
    } catch (error) {
      if (isMissingRelationError(error as { code?: string; message?: string })) {
        return {
          categories: defaultCategories.map((category) => ({ ...category, clinicId })),
          subcategories: defaultSubcategories.map((subcategory) => ({ ...subcategory, clinicId })),
        }
      }
      throw error
    }
  }

  const [categories, subcategories] = await Promise.all([
    fetchExerciseCategoriesFromSupabase(clinicId),
    fetchExerciseSubcategoriesFromSupabase(clinicId),
  ])

  return { categories, subcategories }
}

export async function createExerciseCategoryInSupabase(
  clinicId: string,
  data: Omit<ExerciseCategory, "id" | "clinicId">,
): Promise<ExerciseCategory> {
  const supabase = getSupabaseClient() as any
  const { data: created, error } = await supabase
    .from("exercise_categories")
    .insert({
      clinic_id: clinicId,
      name: data.name,
      sort_order: data.sortOrder,
      is_active: data.isActive,
    })
    .select("*")
    .single()

  if (error || !created) throw error ?? new Error("No se pudo crear categoria")
  return mapCategoryRow(created as ExerciseCategoryRow)
}

export async function updateExerciseCategoryInSupabase(id: string, data: Partial<ExerciseCategory>): Promise<void> {
  const supabase = getSupabaseClient() as any
  const payload: Record<string, unknown> = {}

  if (data.name !== undefined) payload.name = data.name
  if (data.sortOrder !== undefined) payload.sort_order = data.sortOrder
  if (data.isActive !== undefined) payload.is_active = data.isActive

  if (Object.keys(payload).length === 0) return

  const { error } = await supabase.from("exercise_categories").update(payload).eq("id", id)
  if (error) throw error
}

export async function createExerciseSubcategoryInSupabase(
  clinicId: string,
  data: Omit<ExerciseSubcategory, "id" | "clinicId">,
): Promise<ExerciseSubcategory> {
  const supabase = getSupabaseClient() as any
  const { data: created, error } = await supabase
    .from("exercise_subcategories")
    .insert({
      clinic_id: clinicId,
      category_id: data.categoryId,
      name: data.name,
      sort_order: data.sortOrder,
      is_active: data.isActive,
    })
    .select("*")
    .single()

  if (error || !created) throw error ?? new Error("No se pudo crear subcategoria")
  return mapSubcategoryRow(created as ExerciseSubcategoryRow)
}

export async function updateExerciseSubcategoryInSupabase(id: string, data: Partial<ExerciseSubcategory>): Promise<void> {
  const supabase = getSupabaseClient() as any
  const payload: Record<string, unknown> = {}

  if (data.categoryId !== undefined) payload.category_id = data.categoryId
  if (data.name !== undefined) payload.name = data.name
  if (data.sortOrder !== undefined) payload.sort_order = data.sortOrder
  if (data.isActive !== undefined) payload.is_active = data.isActive

  if (Object.keys(payload).length === 0) return

  const { error } = await supabase.from("exercise_subcategories").update(payload).eq("id", id)
  if (error) throw error
}
