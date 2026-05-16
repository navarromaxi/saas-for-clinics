import type { BillingPlan, DentalTreatmentScope } from "@/lib/types"

export const DENTAL_TREATMENT_SCOPE_OPTIONS: Array<{ value: DentalTreatmentScope; label: string }> = [
  { value: "pieza", label: "Por pieza" },
  { value: "cuadrante", label: "Por cuadrante" },
  { value: "arcada", label: "Por arcada" },
  { value: "general", label: "General" },
]

export function getDentalScopeLabel(scope?: DentalTreatmentScope) {
  return DENTAL_TREATMENT_SCOPE_OPTIONS.find((option) => option.value === scope)?.label ?? "General"
}

export function normalizeDentalPlanScope(plan: BillingPlan) {
  return plan.dentalScope ?? "general"
}

export function planRequiresTooth(plan: BillingPlan | undefined) {
  if (!plan) return false
  if (typeof plan.dentalRequiresTooth === "boolean") return plan.dentalRequiresTooth
  return normalizeDentalPlanScope(plan) === "pieza"
}

export const DEFAULT_DENTAL_BILLING_PLANS: Array<
  Omit<BillingPlan, "id" | "clinicId" | "createdAt" | "updatedAt">
> = [
  { name: "Consulta odontológica", planType: "otro", price: 1, description: "", dentalCategory: "consulta", dentalScope: "general", dentalRequiresTooth: false, isActive: true },
  { name: "Control odontológico", planType: "control", price: 1, description: "", dentalCategory: "consulta", dentalScope: "general", dentalRequiresTooth: false, isActive: true },
  { name: "Urgencia odontológica", planType: "otro", price: 1, description: "", dentalCategory: "consulta", dentalScope: "general", dentalRequiresTooth: false, isActive: true },
  { name: "Limpieza de sarro", planType: "otro", price: 1, description: "", dentalCategory: "higiene", dentalScope: "general", dentalRequiresTooth: false, isActive: true },
  { name: "Profilaxis", planType: "otro", price: 1, description: "", dentalCategory: "higiene", dentalScope: "general", dentalRequiresTooth: false, isActive: true },
  { name: "Aplicación de flúor", planType: "otro", price: 1, description: "", dentalCategory: "prevencion", dentalScope: "general", dentalRequiresTooth: false, isActive: true },
  { name: "Sellado de fosas y fisuras", planType: "otro", price: 1, description: "", dentalCategory: "prevencion", dentalScope: "pieza", dentalRequiresTooth: true, isActive: true },
  { name: "Radiografía periapical", planType: "otro", price: 1, description: "", dentalCategory: "diagnostico", dentalScope: "pieza", dentalRequiresTooth: true, isActive: true },
  { name: "Radiografía bite-wing", planType: "otro", price: 1, description: "", dentalCategory: "diagnostico", dentalScope: "cuadrante", dentalRequiresTooth: false, isActive: true },
  { name: "Obturación simple", planType: "otro", price: 1, description: "", dentalCategory: "restauracion", dentalScope: "pieza", dentalRequiresTooth: true, isActive: true },
  { name: "Obturación compuesta", planType: "otro", price: 1, description: "", dentalCategory: "restauracion", dentalScope: "pieza", dentalRequiresTooth: true, isActive: true },
  { name: "Restauración con resina", planType: "otro", price: 1, description: "", dentalCategory: "restauracion", dentalScope: "pieza", dentalRequiresTooth: true, isActive: true },
  { name: "Restauración estética", planType: "otro", price: 1, description: "", dentalCategory: "restauracion", dentalScope: "pieza", dentalRequiresTooth: true, isActive: true },
  { name: "Reconstrucción coronaria", planType: "otro", price: 1, description: "", dentalCategory: "restauracion", dentalScope: "pieza", dentalRequiresTooth: true, isActive: true },
  { name: "Incrustación", planType: "otro", price: 1, description: "", dentalCategory: "protesis", dentalScope: "pieza", dentalRequiresTooth: true, isActive: true },
  { name: "Corona provisoria", planType: "otro", price: 1, description: "", dentalCategory: "protesis", dentalScope: "pieza", dentalRequiresTooth: true, isActive: true },
  { name: "Corona definitiva", planType: "otro", price: 1, description: "", dentalCategory: "protesis", dentalScope: "pieza", dentalRequiresTooth: true, isActive: true },
  { name: "Carilla estética", planType: "otro", price: 1, description: "", dentalCategory: "estetica", dentalScope: "pieza", dentalRequiresTooth: true, isActive: true },
  { name: "Endodoncia unirradicular", planType: "otro", price: 1, description: "", dentalCategory: "endodoncia", dentalScope: "pieza", dentalRequiresTooth: true, isActive: true },
  { name: "Endodoncia multirradicular", planType: "otro", price: 1, description: "", dentalCategory: "endodoncia", dentalScope: "pieza", dentalRequiresTooth: true, isActive: true },
  { name: "Retratamiento de endodoncia", planType: "otro", price: 1, description: "", dentalCategory: "endodoncia", dentalScope: "pieza", dentalRequiresTooth: true, isActive: true },
  { name: "Extracción simple", planType: "otro", price: 1, description: "", dentalCategory: "cirugia", dentalScope: "pieza", dentalRequiresTooth: true, isActive: true },
  { name: "Extracción quirúrgica", planType: "otro", price: 1, description: "", dentalCategory: "cirugia", dentalScope: "pieza", dentalRequiresTooth: true, isActive: true },
  { name: "Exodoncia de tercer molar", planType: "otro", price: 1, description: "", dentalCategory: "cirugia", dentalScope: "pieza", dentalRequiresTooth: true, isActive: true },
  { name: "Raspaje y alisado radicular", planType: "otro", price: 1, description: "", dentalCategory: "periodoncia", dentalScope: "cuadrante", dentalRequiresTooth: false, isActive: true },
  { name: "Tratamiento periodontal", planType: "otro", price: 1, description: "", dentalCategory: "periodoncia", dentalScope: "cuadrante", dentalRequiresTooth: false, isActive: true },
  { name: "Férula de descarga", planType: "otro", price: 1, description: "", dentalCategory: "oclusion", dentalScope: "general", dentalRequiresTooth: false, isActive: true },
  { name: "Ajuste oclusal", planType: "otro", price: 1, description: "", dentalCategory: "oclusion", dentalScope: "general", dentalRequiresTooth: false, isActive: true },
  { name: "Blanqueamiento dental", planType: "otro", price: 1, description: "", dentalCategory: "estetica", dentalScope: "arcada", dentalRequiresTooth: false, isActive: true },
  { name: "Implante dental", planType: "otro", price: 1, description: "", dentalCategory: "implantologia", dentalScope: "pieza", dentalRequiresTooth: true, isActive: true },
  { name: "Pilar protésico", planType: "otro", price: 1, description: "", dentalCategory: "implantologia", dentalScope: "pieza", dentalRequiresTooth: true, isActive: true },
  { name: "Prótesis parcial removible", planType: "otro", price: 1, description: "", dentalCategory: "protesis", dentalScope: "arcada", dentalRequiresTooth: false, isActive: true },
  { name: "Prótesis total", planType: "otro", price: 1, description: "", dentalCategory: "protesis", dentalScope: "arcada", dentalRequiresTooth: false, isActive: true },
  { name: "Cementado", planType: "otro", price: 1, description: "", dentalCategory: "protesis", dentalScope: "pieza", dentalRequiresTooth: true, isActive: true },
  { name: "Recementado", planType: "otro", price: 1, description: "", dentalCategory: "protesis", dentalScope: "pieza", dentalRequiresTooth: true, isActive: true },
  { name: "Ortodoncia control", planType: "otro", price: 1, description: "", dentalCategory: "ortodoncia", dentalScope: "general", dentalRequiresTooth: false, isActive: true },
  { name: "Cambio de arco o activación", planType: "otro", price: 1, description: "", dentalCategory: "ortodoncia", dentalScope: "general", dentalRequiresTooth: false, isActive: true },
  { name: "Retiro de brackets", planType: "otro", price: 1, description: "", dentalCategory: "ortodoncia", dentalScope: "arcada", dentalRequiresTooth: false, isActive: true },
  { name: "Control postoperatorio", planType: "otro", price: 1, description: "", dentalCategory: "seguimiento", dentalScope: "general", dentalRequiresTooth: false, isActive: true },
]
