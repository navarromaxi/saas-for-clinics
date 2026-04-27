import type { ExerciseCategory, ExerciseSubcategory, Session } from "@/lib/types"

export function getSessionCategory(
  session: Pick<Session, "exerciseCategoryId">,
  categories: ExerciseCategory[],
) {
  if (!session.exerciseCategoryId) return null
  return categories.find((category) => category.id === session.exerciseCategoryId) ?? null
}

export function getSessionSubcategory(
  session: Pick<Session, "exerciseSubcategoryId">,
  subcategories: ExerciseSubcategory[],
) {
  if (!session.exerciseSubcategoryId) return null
  return subcategories.find((subcategory) => subcategory.id === session.exerciseSubcategoryId) ?? null
}
