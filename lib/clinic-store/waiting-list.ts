"use client"

import { useCallback } from "react"
import type { Dispatch, SetStateAction } from "react"
import { assertPersistedId } from "../mutation-feedback"
import type { WaitingListEntry, Clinic } from "../types"
import { createWaitingListEntryInSupabase, deleteWaitingListEntryInSupabase, updateWaitingListEntryInSupabase } from "../supabase/waiting-list"
import { generateId } from "./helpers"

export function useWaitingListActions({ supabaseEnabled, clinic, setWaitingList }: {
  supabaseEnabled: boolean
  clinic: Clinic
  setWaitingList: Dispatch<SetStateAction<WaitingListEntry[]>>
}) {
  // Waiting List
  const addToWaitingList = useCallback(async (data: Omit<WaitingListEntry, "id" | "clinicId" | "addedAt">) => {
    const entry: WaitingListEntry = supabaseEnabled ? await createWaitingListEntryInSupabase(clinic.id, data) : { ...data, id: generateId("wl"), clinicId: clinic.id, addedAt: new Date().toISOString().split("T")[0] }
    setWaitingList(prev => [...prev, entry])

    return entry
  }, [clinic.id, supabaseEnabled, setWaitingList])

  const updateWaitingListEntry = useCallback(async (id: string, data: Partial<WaitingListEntry>) => {
    if (supabaseEnabled) {
      assertPersistedId(id)
      await updateWaitingListEntryInSupabase(id, data)
    }
    setWaitingList(prev => prev.map(e => e.id === id ? { ...e, ...data } : e))

  }, [supabaseEnabled, setWaitingList])

  const removeFromWaitingList = useCallback(async (id: string) => {
    if (supabaseEnabled) {
      assertPersistedId(id)
      await deleteWaitingListEntryInSupabase(id)
    }
    setWaitingList(prev => prev.filter(e => e.id !== id))

  }, [supabaseEnabled, setWaitingList])

  return { addToWaitingList, updateWaitingListEntry, removeFromWaitingList }
}
