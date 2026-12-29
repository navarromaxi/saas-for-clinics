"use client"

import { useCallback, useState, type Dispatch, type SetStateAction } from "react"

/** Reset a draft when its owner changes, before children render stale values. */
export function useResettableState<T>(key: string, initial: T | (() => T)): [T, Dispatch<SetStateAction<T>>] {
  const initialize = () => typeof initial === "function" ? (initial as () => T)() : initial
  const [snapshot, setSnapshot] = useState(() => ({ key, value: initialize() }))
  let value = snapshot.value
  if (snapshot.key !== key) {
    value = initialize()
    setSnapshot({ key, value })
  }
  const setValue = useCallback<Dispatch<SetStateAction<T>>>((update) => {
    setSnapshot((current) => ({
      key,
      value: typeof update === "function" ? (update as (previous: T) => T)(current.value) : update,
    }))
  }, [key])
  return [value, setValue]
}
