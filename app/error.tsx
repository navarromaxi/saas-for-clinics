"use client"

import { useEffect } from "react"
import { Button } from "@/components/ui/button"

export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  useEffect(() => {
    console.error("App error boundary:", error)
  }, [error])

  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-4 px-4 text-center">
      <h1 className="text-2xl font-semibold">Ocurrio un error inesperado</h1>
      <p className="max-w-md text-sm text-muted-foreground">
        Intenta nuevamente. Si el problema persiste, revisa logs o contacta soporte.
      </p>
      <Button onClick={reset}>Reintentar</Button>
    </div>
  )
}

