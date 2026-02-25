"use client"

import { useEffect } from "react"

export default function GlobalError({
  error,
}: {
  error: Error & { digest?: string }
}) {
  useEffect(() => {
    console.error("Global app error boundary:", error)
  }, [error])

  return (
    <html lang="es">
      <body>
        <div className="flex min-h-screen flex-col items-center justify-center gap-3 px-4 text-center">
          <h1 className="text-2xl font-semibold">Error critico de la aplicacion</h1>
          <p className="text-sm text-muted-foreground">Recarga la pagina. Si sigue fallando, revisa logs del deploy.</p>
        </div>
      </body>
    </html>
  )
}

