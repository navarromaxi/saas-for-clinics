import type { Branch } from "@/lib/types"

type PublicBookingBranchLike = Pick<Branch, "name" | "isPrimary" | "onlineBookingSlug"> & {
  clinicName?: string
}

export function normalizeOnlineBookingSlug(value: string) {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .replace(/-{2,}/g, "-")
}

export function buildDefaultOnlineBookingSlug(branch: Pick<Branch, "name" | "isPrimary">, clinicName?: string) {
  const branchSlug = normalizeOnlineBookingSlug(branch.name)
  const clinicSlug = normalizeOnlineBookingSlug(clinicName ?? "")

  if (!clinicSlug) {
    return branchSlug || "turnos"
  }

  if (!branchSlug || branch.isPrimary || branchSlug === "sucursal-principal" || branchSlug === "principal") {
    return clinicSlug
  }

  if (branchSlug === clinicSlug || branchSlug.startsWith(`${clinicSlug}-`)) {
    return branchSlug
  }

  return `${clinicSlug}-${branchSlug}`
}

export function getOnlineBookingSlug(branch: PublicBookingBranchLike) {
  const customSlug = normalizeOnlineBookingSlug(branch.onlineBookingSlug ?? "")
  if (customSlug) return customSlug
  return buildDefaultOnlineBookingSlug(branch, branch.clinicName)
}
