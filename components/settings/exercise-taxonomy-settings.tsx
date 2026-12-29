"use client"

import { useMemo, useState } from "react"
import { Pencil, Plus, Power, PowerOff, Search } from "lucide-react"
import { toast } from "sonner"
import { useClinic } from "@/lib/store"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/shared/async-button"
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
const INITIAL_VISIBLE_ITEMS = 5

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
  const [categorySearch, setCategorySearch] = useState("")
  const [subcategorySearch, setSubcategorySearch] = useState("")
  const [showAllCategories, setShowAllCategories] = useState(false)
  const [showAllSubcategories, setShowAllSubcategories] = useState(false)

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

  const filteredCategories = useMemo(() => {
    const query = categorySearch.trim().toLowerCase()
    if (!query) return sortedCategories
    return sortedCategories.filter((category) => category.name.toLowerCase().includes(query))
  }, [categorySearch, sortedCategories])

  const filteredSubcategories = useMemo(() => {
    const query = subcategorySearch.trim().toLowerCase()
    if (!query) return sortedSubcategories
    return sortedSubcategories.filter((subcategory) => {
      const categoryName = categoryMap.get(subcategory.categoryId)?.name ?? ""
      return (
        subcategory.name.toLowerCase().includes(query) ||
        categoryName.toLowerCase().includes(query)
      )
    })
  }, [categoryMap, sortedSubcategories, subcategorySearch])

  const visibleCategories = showAllCategories ? filteredCategories : filteredCategories.slice(0, INITIAL_VISIBLE_ITEMS)
  const visibleSubcategories = showAllSubcategories ? filteredSubcategories : filteredSubcategories.slice(0, INITIAL_VISIBLE_ITEMS)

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

  const handleSaveCategory = async () => {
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
      await updateExerciseCategory(editingCategoryId, {
        name,
        isActive: categoryForm.isActive,
      })
      toast.success("Categoria actualizada")
    } else {
      await addExerciseCategory({
        name,
        isActive: true,
        sortOrder: sortedCategories.length + 1,
      })
      toast.success("Categoria creada")
    }

    resetCategoryForm()
  }

  const handleSaveSubcategory = async () => {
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
      await updateExerciseSubcategory(editingSubcategoryId, {
        categoryId: subcategoryForm.categoryId,
        name,
        isActive: subcategoryForm.isActive,
      })
      toast.success("Subcategoria actualizada")
    } else {
      const siblings = sortedSubcategories.filter((subcategory) => subcategory.categoryId === subcategoryForm.categoryId)
      await addExerciseSubcategory({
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

  const toggleCategoryActive = async (category: ExerciseCategory) => {
    await updateExerciseCategory(category.id, { isActive: !category.isActive })
    toast.success(category.isActive ? "Categoria desactivada" : "Categoria reactivada")
  }

  const toggleSubcategoryActive = async (subcategory: ExerciseSubcategory) => {
    await updateExerciseSubcategory(subcategory.id, { isActive: !subcategory.isActive })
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

          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={categorySearch}
              onChange={(event) => {
                setCategorySearch(event.target.value)
                setShowAllCategories(false)
              }}
              placeholder="Buscar categoria..."
              className="pl-9"
            />
          </div>

          <div className="flex flex-col gap-3">
            {visibleCategories.map((category) => (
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
                  <Button size="sm" variant="outline" onClick={async () => await toggleCategoryActive(category)}>
                    {category.isActive ? <PowerOff className="mr-1.5 h-3.5 w-3.5" /> : <Power className="mr-1.5 h-3.5 w-3.5" />}
                    {category.isActive ? "Desactivar" : "Activar"}
                  </Button>
                </div>
              </div>
            ))}
          </div>

          {filteredCategories.length > INITIAL_VISIBLE_ITEMS && (
            <div className="flex justify-end">
              <Button variant="ghost" size="sm" onClick={() => setShowAllCategories((prev) => !prev)}>
                {showAllCategories ? "Ver menos" : `Ver mas (${filteredCategories.length - INITIAL_VISIBLE_ITEMS} mas)`}
              </Button>
            </div>
          )}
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

          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={subcategorySearch}
              onChange={(event) => {
                setSubcategorySearch(event.target.value)
                setShowAllSubcategories(false)
              }}
              placeholder="Buscar subcategoria o categoria..."
              className="pl-9"
            />
          </div>

          <div className="flex flex-col gap-3">
            {visibleSubcategories.map((subcategory) => (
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
                  <Button size="sm" variant="outline" onClick={async () => await toggleSubcategoryActive(subcategory)}>
                    {subcategory.isActive ? <PowerOff className="mr-1.5 h-3.5 w-3.5" /> : <Power className="mr-1.5 h-3.5 w-3.5" />}
                    {subcategory.isActive ? "Desactivar" : "Activar"}
                  </Button>
                </div>
              </div>
            ))}
          </div>

          {filteredSubcategories.length > INITIAL_VISIBLE_ITEMS && (
            <div className="flex justify-end">
              <Button variant="ghost" size="sm" onClick={() => setShowAllSubcategories((prev) => !prev)}>
                {showAllSubcategories ? "Ver menos" : `Ver mas (${filteredSubcategories.length - INITIAL_VISIBLE_ITEMS} mas)`}
              </Button>
            </div>
          )}
        </CardContent>
      </Card>
    </>
  )
}
