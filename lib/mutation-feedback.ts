export function mutationErrorMessage(error: unknown): string {
  const message = error instanceof Error ? error.message :
    typeof error === "object" && error !== null && "message" in error ? String(error.message) : ""
  if (/fetch|network|offline|failed to fetch/i.test(message)) {
    return "No se pudo confirmar el cambio. Revisá tu conexión y volvé a intentarlo."
  }
  return message || "No se pudo guardar el cambio. Tus datos siguen en el formulario; volvé a intentarlo."
}

export function assertPersistedId(id: string): void {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) {
    throw new Error("Este registro todavía no está guardado. Recargá sus datos antes de modificarlo.")
  }
}
