"use client"

import { useMemo, useState } from "react"
import { Pencil, Plus, Power, PowerOff } from "lucide-react"
import { toast } from "sonner"
import { useClinic } from "@/lib/store"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Badge } from "@/components/ui/badge"
import type { ExerciseCategory, ExerciseSubcategory } from "@/lib/types"

type CategoryFormState = {
  name: string
  isActive: boolean
}

type SubcategoryFormState = {
  categoryId: string
  name: string
  isActive: boolean
}

const emptyCategoryForm: CategoryFormState = { name: "", isActive: true }
const emptySubcategoryForm: SubcategoryFormState = { categoryId: "", name: "", isActive: true }

export function ExerciseTaxonomySettings() {
  const {
    exerciseCategories,
    exerciseSubcategories,
    addExerciseCategory,
    updateExerciseCategory,
    addExerciseSubcategory,
    updateExerciseSubcategory,
  } = useClinic()

  const [categoryForm, setCategoryForm] = useState<CategoryFormState>(emptyCategoryForm)
  const [subcategoryForm, setSubcategoryForm] = useState<SubcategoryFormState>(emptySubcategoryForm)
  const [editingCategoryId, setEditingCategoryId] = useState<string | null>(null)
  const [editingSubcategoryId, setEditingSubcategoryId] = useState<string | null>(null)

  const sortedCategories = useMemo(
    () => [...exerciseCategories].sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name)),
    [exerciseCategories],
  )

  const categoryMap = useMemo(
    () => new Map(sortedCategories.map((category) => [category.id, category])),
    [sortedCategories],
  )

  const sortedSubcategories = useMemo(
    () =>
      [...exerciseSubcategories].sort((a, b) => {
        const categoryA = categoryMap.get(a.categoryId)?.name ?? ""
        const categoryB = categoryMap.get(b.categoryId)?.name ?? ""
        return categoryA.localeCompare(categoryB) || a.sortOrder - b.sortOrder || a.name.localeCompare(b.name)
      }),
    [categoryMap, exerciseSubcategories],
  )

  const activeCategories = useMemo(() => {
    const selectedCategory = sortedCategories.find((category) => category.id === subcategoryForm.categoryId)
    if (!selectedCategory) return sortedCategories.filter((category) => category.isActive)
    return sortedCategories.filter((category) => category.isActive || category.id === selectedCategory.id)
  }, [sortedCategories, subcategoryForm.categoryId])

  const resetCategoryForm = () => {
    setCategoryForm(emptyCategoryForm)
    setEditingCategoryId(null)
  }

  const resetSubcategoryForm = () => {
    setSubcategoryForm(emptySubcategoryForm)
    setEditingSubcategoryId(null)
  }

  const handleSaveCategory = () => {
    const name = categoryForm.name.trim()
    if (!name) {
      toast.error("Ingresa un nombre para la categoria")
      return
    }

    const existing = sortedCategories.find(
      (category) => category.name.toLowerCase() === name.toLowerCase() && category.id !== editingCategoryId,
    )
    if (existing) {
      toast.error("Ya existe una categoria con ese nombre")
      return
    }

    if (editingCategoryId) {
      updateExerciseCategory(editingCategoryId, {
        name,
        isActive: categoryForm.isActive,
      })
      toast.success("Categoria actualizada")
    } else {
      addExerciseCategory({
        name,
        isActive: true,
        sortOrder: sortedCategories.length + 1,
      })
      toast.success("Categoria creada")
    }

    resetCategoryForm()
  }

  const handleSaveSubcategory = () => {
    const name = subcategoryForm.name.trim()
    if (!subcategoryForm.categoryId) {
      toast.error("Selecciona una categoria")
      return
    }
    if (!name) {
      toast.error("Ingresa un nombre para la subcategoria")
      return
    }

    const existing = sortedSubcategories.find(
      (subcategory) =>
        subcategory.categoryId === subcategoryForm.categoryId &&
        subcategory.name.toLowerCase() === name.toLowerCase() &&
        subcategory.id !== editingSubcategoryId,
    )
    if (existing) {
      toast.error("Ya existe esa subcategoria dentro de la categoria elegida")
      return
    }

    if (editingSubcategoryId) {
      updateExerciseSubcategory(editingSubcategoryId, {
        categoryId: subcategoryForm.categoryId,
        name,
        isActive: subcategoryForm.isActive,
      })
      toast.success("Subcategoria actualizada")
    } else {
      const siblings = sortedSubcategories.filter((subcategory) => subcategory.categoryId === subcategoryForm.categoryId)
      addExerciseSubcategory({
        categoryId: subcategoryForm.categoryId,
        name,
        isActive: true,
        sortOrder: siblings.length + 1,
      })
      toast.success("Subcategoria creada")
    }

    resetSubcategoryForm()
  }

  const startEditCategory = (category: ExerciseCategory) => {
    setEditingCategoryId(category.id)
    setCategoryForm({
      name: category.name,
      isActive: category.isActive,
    })
  }

  const startEditSubcategory = (subcategory: ExerciseSubcategory) => {
    setEditingSubcategoryId(subcategory.id)
    setSubcategoryForm({
      categoryId: subcategory.categoryId,
      name: subcategory.name,
      isActive: subcategory.isActive,
    })
  }

  const toggleCategoryActive = (category: ExerciseCategory) => {
    updateExerciseCategory(category.id, { isActive: !category.isActive })
    toast.success(category.isActive ? "Categoria desactivada" : "Categoria reactivada")
  }

  const toggleSubcategoryActive = (subcategory: ExerciseSubcategory) => {
    updateExerciseSubcategory(subcategory.id, { isActive: !subcategory.isActive })
    toast.success(subcategory.isActive ? "Subcategoria desactivada" : "Subcategoria reactivada")
  }

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>Categorias de ejercicios</CardTitle>
          <CardDescription>Define las categorias que usara esta clinica al crear ejercicios.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto_auto] sm:items-end">
            <div className="space-y-2">
              <Label htmlFor="exercise-category-name">Nombre</Label>
              <Input
                id="exercise-category-name"
                value={categoryForm.name}
                onChange={(event) => setCategoryForm((prev) => ({ ...prev, name: event.target.value }))}
                placeholder="Ej: Terapia manual"
              />
            </div>
            <Button onClick={handleSaveCategory}>
              <Plus className="mr-2 h-4 w-4" />
              {editingCategoryId ? "Guardar" : "Agregar"}
            </Button>
            {editingCategoryId && (
              <Button variant="outline" onClick={resetCategoryForm}>
                Cancelar
              </Button>
            )}
          </div>

          <div className="flex flex-col gap-3">
            {sortedCategories.map((category) => (
              <div key={category.id} className="flex flex-col gap-3 rounded-lg border p-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-2">
                  <span className="font-medium">{category.name}</span>
                  <Badge variant={category.isActive ? "secondary" : "outline"}>
                    {category.isActive ? "Activa" : "Inactiva"}
                  </Badge>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" variant="outline" onClick={() => startEditCategory(category)}>
                    <Pencil className="mr-1.5 h-3.5 w-3.5" />
                    Editar
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => toggleCategoryActive(category)}>
                    {category.isActive ? <PowerOff className="mr-1.5 h-3.5 w-3.5" /> : <Power className="mr-1.5 h-3.5 w-3.5" />}
                    {category.isActive ? "Desactivar" : "Activar"}
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Subcategorias de ejercicios</CardTitle>
          <CardDescription>Asocia subcategorias a cada categoria para ordenar mejor la biblioteca.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto_auto] sm:items-end">
            <div className="space-y-2">
              <Label>Categoria</Label>
              <Select
                value={subcategoryForm.categoryId}
                onValueChange={(value) => setSubcategoryForm((prev) => ({ ...prev, categoryId: value }))}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Seleccionar categoria" />
                </SelectTrigger>
                <SelectContent>
                  {activeCategories.map((category) => (
                    <SelectItem key={category.id} value={category.id}>
                      {category.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="exercise-subcategory-name">Subcategoria</Label>
              <Input
                id="exercise-subcategory-name"
                value={subcategoryForm.name}
                onChange={(event) => setSubcategoryForm((prev) => ({ ...prev, name: event.target.value }))}
                placeholder="Ej: Hombro, Core, Neural"
              />
            </div>

            <Button onClick={handleSaveSubcategory}>
              <Plus className="mr-2 h-4 w-4" />
              {editingSubcategoryId ? "Guardar" : "Agregar"}
            </Button>

            {editingSubcategoryId && (
              <Button variant="outline" onClick={resetSubcategoryForm}>
                Cancelar
              </Button>
            )}
          </div>

          <div className="flex flex-col gap-3">
            {sortedSubcategories.map((subcategory) => (
              <div key={subcategory.id} className="flex flex-col gap-3 rounded-lg border p-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-medium">{subcategory.name}</span>
                  <Badge variant="outline">{categoryMap.get(subcategory.categoryId)?.name ?? "Sin categoria"}</Badge>
                  <Badge variant={subcategory.isActive ? "secondary" : "outline"}>
                    {subcategory.isActive ? "Activa" : "Inactiva"}
                  </Badge>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" variant="outline" onClick={() => startEditSubcategory(subcategory)}>
                    <Pencil className="mr-1.5 h-3.5 w-3.5" />
                    Editar
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => toggleSubcategoryActive(subcategory)}>
                    {subcategory.isActive ? <PowerOff className="mr-1.5 h-3.5 w-3.5" /> : <Power className="mr-1.5 h-3.5 w-3.5" />}
                    {subcategory.isActive ? "Desactivar" : "Activar"}
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </>
  )
}
