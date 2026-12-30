"use client"

import { useCallback } from "react"
import type { Dispatch, SetStateAction } from "react"
import { assertPersistedId } from "../mutation-feedback"
import type { Branch, Clinic, Professional } from "../types"
import { normalizeOnlineBookingSlug } from "../online-booking-slug"
import { createBranchInSupabase, updateBranchInSupabase } from "../supabase/branches"
import { getBranchLimitForPlan } from "../subscription"
import { createProfessionalInSupabase, deleteProfessionalInSupabase, updateProfessionalInSupabase } from "../supabase/professionals"
import { generateId } from "./helpers"

export function useTeamActions({ supabaseEnabled, clinic, branches, setBranches, setProfessionals }: {
  supabaseEnabled: boolean
  clinic: Clinic
  branches: Branch[]
  setBranches: Dispatch<SetStateAction<Branch[]>>
  setProfessionals: Dispatch<SetStateAction<Professional[]>>
}) {
  const addBranch = useCallback(async (data: Omit<Branch, "id" | "clinicId">) => {
    const branchLimit = getBranchLimitForPlan(clinic.subscriptionPlan)
    if (branchLimit !== null && branches.length >= branchLimit) {
      throw new Error(`El plan basico permite hasta ${branchLimit} sucursales. Actualiza a Premium para agregar mas.`)
    }

    const normalizedData: Omit<Branch, "id" | "clinicId"> = {
      ...data,
      onlineBookingSlug: data.onlineBookingSlug ? normalizeOnlineBookingSlug(data.onlineBookingSlug) : undefined,
      googleCalendarConnected: data.googleCalendarConnected ?? false,
      onlineBookingEnabled: data.onlineBookingEnabled ?? false,
      onlineBookingDepositAmount: data.onlineBookingDepositAmount ?? 500,
      onlineBookingSlotIntervalMinutes: data.onlineBookingSlotIntervalMinutes ?? 30,
      onlineBookingCapacity: data.onlineBookingCapacity ?? 1,
    }

    const branch: Branch = supabaseEnabled ? await createBranchInSupabase(clinic.id, normalizedData) : {
      ...normalizedData,
      id: generateId("branch"),
      clinicId: clinic.id,
    }

    setBranches((prev) => [...prev, branch].sort((a, b) => Number(b.isPrimary) - Number(a.isPrimary) || a.name.localeCompare(b.name)))

    return branch
  }, [branches.length, clinic.id, clinic.subscriptionPlan, supabaseEnabled, setBranches])

  const updateBranch = useCallback(async (id: string, data: Partial<Branch>) => {
    const normalizedData: Partial<Branch> = {
      ...data,
      ...(data.onlineBookingSlug !== undefined
        ? { onlineBookingSlug: data.onlineBookingSlug ? normalizeOnlineBookingSlug(data.onlineBookingSlug) : undefined }
        : {}),
    }

    if (supabaseEnabled) {
      assertPersistedId(id)
      await updateBranchInSupabase(id, normalizedData)
    }
    setBranches((prev) =>
      prev
        .map((branch) => (branch.id === id ? { ...branch, ...normalizedData } : branch))
        .sort((a, b) => Number(b.isPrimary) - Number(a.isPrimary) || a.name.localeCompare(b.name)),
    )

  }, [supabaseEnabled, setBranches])

  const addProfessional = useCallback(async (data: Omit<Professional, "id" | "clinicId" | "createdAt" | "updatedAt">) => {
    const now = new Date().toISOString().split("T")[0]
    const professional: Professional = supabaseEnabled ? await createProfessionalInSupabase(clinic.id, data) : {
      ...data,
      id: generateId("prof"),
      clinicId: clinic.id,
      firstName: data.firstName.trim(),
      lastName: data.lastName.trim(),
      role: data.role.trim(),
      specialty: data.specialty?.trim() || undefined,
      phone: data.phone?.trim() || undefined,
      email: data.email?.trim() || undefined,
      notes: data.notes?.trim() || undefined,
      isActive: data.isActive,
      createdAt: now,
      updatedAt: now,
    }

    setProfessionals((prev) =>
      [...prev, professional].sort((a, b) => `${a.lastName} ${a.firstName}`.localeCompare(`${b.lastName} ${b.firstName}`)),
    )

    return professional
  }, [clinic.id, supabaseEnabled, setProfessionals])

  const updateProfessional = useCallback(async (id: string, data: Partial<Professional>) => {
    const now = new Date().toISOString().split("T")[0]

    if (supabaseEnabled) {
      assertPersistedId(id)
      await updateProfessionalInSupabase(id, data)
    }
    setProfessionals((prev) =>
      prev
        .map((professional) =>
          professional.id === id
            ? {
                ...professional,
                ...data,
                firstName: data.firstName !== undefined ? data.firstName.trim() : professional.firstName,
                lastName: data.lastName !== undefined ? data.lastName.trim() : professional.lastName,
                role: data.role !== undefined ? data.role.trim() : professional.role,
                specialty: data.specialty !== undefined ? (data.specialty?.trim() || undefined) : professional.specialty,
                phone: data.phone !== undefined ? (data.phone?.trim() || undefined) : professional.phone,
                email: data.email !== undefined ? (data.email?.trim() || undefined) : professional.email,
                notes: data.notes !== undefined ? (data.notes?.trim() || undefined) : professional.notes,
                updatedAt: now,
              }
            : professional,
        )
        .sort((a, b) => `${a.lastName} ${a.firstName}`.localeCompare(`${b.lastName} ${b.firstName}`)),
    )

  }, [supabaseEnabled, setProfessionals])

  const deleteProfessional = useCallback(async (id: string) => {
    if (supabaseEnabled) {
      assertPersistedId(id)
      await deleteProfessionalInSupabase(id)
    }
    setProfessionals((prev) => prev.filter((professional) => professional.id !== id))

  }, [supabaseEnabled, setProfessionals])

  return { addBranch, updateBranch, addProfessional, updateProfessional, deleteProfessional }
}
