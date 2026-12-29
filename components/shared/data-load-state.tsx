import { Button } from "@/components/ui/button"

export function DataLoadState({ error, onRetry, label = "Cargando información..." }: {
  error?: string | null
  onRetry: () => void
  label?: string
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 py-12 text-center" role={error ? "alert" : "status"}>
      <p className="text-sm text-muted-foreground">{error ? "No pudimos cargar la información. Volvé a intentarlo." : label}</p>
      {error && <Button variant="outline" onClick={onRetry}>Reintentar</Button>}
    </div>
  )
}
