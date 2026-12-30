"use client"

import { useCallback } from "react"
import type { Dispatch, SetStateAction, MutableRefObject } from "react"
import { assertPersistedId } from "../mutation-feedback"
import type { Clinic, Supply, SupplyMovement } from "../types"
import { createSupplyInSupabase, createSupplyMovementInSupabase, deleteSupplyInSupabase, updateSupplyInSupabase } from "../supabase/supplies"
import { generateId } from "./helpers"

export function useSupplyActions({ supabaseEnabled, clinic, setSupplies, setSupplyMovements, pendingSupplyMovements }: {
  supabaseEnabled: boolean
  clinic: Clinic
  setSupplies: Dispatch<SetStateAction<Supply[]>>
  setSupplyMovements: Dispatch<SetStateAction<SupplyMovement[]>>
  pendingSupplyMovements: MutableRefObject<Map<string, string>>
}) {
  const addSupply = useCallback(async (data: Omit<Supply, "id" | "clinicId" | "createdAt" | "updatedAt">) => {
    const now = new Date().toISOString().split("T")[0]
    const supply: Supply = supabaseEnabled ? await createSupplyInSupabase(clinic.id, data) : {
      ...data,
      id: generateId("sup"),
      clinicId: clinic.id,
      name: data.name.trim(),
      supplier: data.supplier?.trim() || undefined,
      description: data.description?.trim() || undefined,
      createdAt: now,
      updatedAt: now,
    }

    setSupplies((prev) => [...prev, supply].sort((a, b) => a.name.localeCompare(b.name)))

    return supply
  }, [clinic.id, supabaseEnabled, setSupplies])

  const updateSupply = useCallback(async (id: string, data: Partial<Supply>) => {
    const now = new Date().toISOString().split("T")[0]

    if (supabaseEnabled) {
      assertPersistedId(id)
      await updateSupplyInSupabase(id, data)
    }
    setSupplies((prev) =>
      prev
        .map((supply) =>
          supply.id === id
            ? {
                ...supply,
                ...data,
                name: data.name !== undefined ? data.name.trim() : supply.name,
                supplier: data.supplier !== undefined ? (data.supplier?.trim() || undefined) : supply.supplier,
                description: data.description !== undefined ? (data.description?.trim() || undefined) : supply.description,
                updatedAt: now,
              }
            : supply,
        )
        .sort((a, b) => a.name.localeCompare(b.name)),
    )

  }, [supabaseEnabled, setSupplies])

  const deleteSupply = useCallback(async (id: string) => {
    if (supabaseEnabled) {
      assertPersistedId(id)
      await deleteSupplyInSupabase(id)
    }
    setSupplies((prev) => prev.filter((supply) => supply.id !== id))
    setSupplyMovements((prev) => prev.filter((movement) => movement.supplyId !== id))

  }, [supabaseEnabled, setSupplies, setSupplyMovements])

  const addSupplyMovement = useCallback(async (data: Omit<SupplyMovement, "id" | "clinicId" | "createdAt">) => {
    const createdAt = new Date().toISOString().split("T")[0]
    const key = JSON.stringify([clinic.id, data])
    let movementId = pendingSupplyMovements.current.get(key)
    if (supabaseEnabled && !movementId) {
      movementId = crypto.randomUUID()
      pendingSupplyMovements.current.set(key, movementId)
    }
    const movement: SupplyMovement = supabaseEnabled
      ? await createSupplyMovementInSupabase(clinic.id, data, movementId)
      : {
      ...data,
      id: generateId("supmov"),
      clinicId: clinic.id,
      notes: data.notes?.trim() || undefined,
      createdAt,
    }

    if (supabaseEnabled) {
      assertPersistedId(data.supplyId)
      await updateSupplyInSupabase(data.supplyId, { currentStock: data.newStock })
      pendingSupplyMovements.current.delete(key)
    }

    setSupplyMovements((prev) =>
      [movement, ...prev].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt)),
    )
    setSupplies((prev) =>
      prev
        .map((supply) =>
          supply.id === data.supplyId
            ? { ...supply, currentStock: data.newStock, updatedAt: createdAt }
            : supply,
        )
        .sort((a, b) => a.name.localeCompare(b.name)),
    )

    return movement
  }, [clinic.id, supabaseEnabled, setSupplies, setSupplyMovements, pendingSupplyMovements])

  return { addSupply, updateSupply, deleteSupply, addSupplyMovement }
}
