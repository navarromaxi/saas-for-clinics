"use client"

import { useCallback, useEffect, useState } from "react"

/** A key change hides old results immediately; late responses cannot replace a newer query. */
export function useRemoteQuery<T>(key: string, query: () => Promise<T>, enabled = true) {
  const [attempt, setAttempt] = useState(0)
  const [result, setResult] = useState<{ key: string; data?: T; error?: string }>()
  const requestKey = `${key}:${attempt}`
  useEffect(() => {
    if (!enabled) return
    let cancelled = false
    void query().then(
      (data) => { if (!cancelled) setResult({ key: requestKey, data }) },
      (error: unknown) => {
        if (!cancelled) setResult({ key: requestKey, error: error instanceof Error ? error.message : "No se pudieron cargar los datos" })
      },
    )
    return () => { cancelled = true }
  }, [requestKey, query, enabled])
  const current = result?.key === requestKey ? result : undefined
  const retry = useCallback(() => setAttempt((value) => value + 1), [])
  return { data: current?.data, error: current?.error, loading: enabled && !current, retry }
}
