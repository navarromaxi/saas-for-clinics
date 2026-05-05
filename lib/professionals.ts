import type { Professional } from "./types"

export function getProfessionalDisplayName(professional: Pick<Professional, "firstName" | "lastName">) {
  return `${professional.firstName} ${professional.lastName}`.trim()
}
