import type { Clinic } from "../types"
import { normalizeClinicType } from "../clinic-specialties"

export function generateId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`
}

export function loadFromStorage<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback
  try {
    const stored = localStorage.getItem(`kinesioapp_${key}`)
    return stored ? JSON.parse(stored) : fallback
  } catch {
    return fallback
  }
}

export function loadOptionalFromStorage<T>(key: string): T | undefined {
  if (typeof window === "undefined") return undefined
  try {
    const stored = localStorage.getItem(`kinesioapp_${key}`)
    return stored ? (JSON.parse(stored) as T) : undefined
  } catch {
    return undefined
  }
}

export function saveToStorage<T>(key: string, value: T): void {
  if (typeof window === "undefined") return
  try {
    localStorage.setItem(`kinesioapp_${key}`, JSON.stringify(value))
  } catch {
    // Storage full or not available
  }
}

export function isUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)
}

export function normalizeClinic(clinic: Clinic): Clinic {
  return {
    ...clinic,
    subscriptionPlan: clinic.subscriptionPlan === "basic" ? "basic" : "premium",
    clinicType: normalizeClinicType(clinic.clinicType),
  }
}
