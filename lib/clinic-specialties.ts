import type { ClinicType } from "./types"

export type ClinicModuleId =
  | "dashboard"
  | "patients"
  | "odontology"
  | "supplies"
  | "agenda"
  | "professionals"
  | "sessions"
  | "payments"
  | "plans"
  | "expenses"
  | "waiting-list"
  | "exercises"
  | "room"
  | "reception"
  | "attendance"
  | "groups"
  | "reports"
  | "administration"
  | "settings"

type ClinicSpecialtyConfig = {
  type: ClinicType
  label: string
  badge: string
  sidebarCaption: string
  dashboardDescription: string
  settingsDescription: string
  enabledModules: ClinicModuleId[]
  moduleLabels: Record<ClinicModuleId, string>
}

export const clinicSpecialtyConfig: Record<ClinicType, ClinicSpecialtyConfig> = {
  physio: {
    type: "physio",
    label: "Fisioterapia",
    badge: "Fisio",
    sidebarCaption: "Sistema de fisioterapia",
    dashboardDescription: "Resumen general de la clínica y seguimiento operativo diario.",
    settingsDescription: "Ajustes generales de la clínica y herramientas de fisioterapia.",
    enabledModules: [
      "dashboard",
      "patients",
      "agenda",
      "professionals",
      "sessions",
      "payments",
      "plans",
      "expenses",
      "waiting-list",
      "exercises",
      "room",
      "reception",
      "attendance",
      "groups",
      "reports",
      "administration",
      "settings",
    ],
    moduleLabels: {
      dashboard: "Dashboard",
      patients: "Pacientes",
      odontology: "Odontología",
      supplies: "Insumos",
      agenda: "Agenda",
      professionals: "Profesionales",
      sessions: "Consultas",
      payments: "Pagos",
      plans: "Planes",
      expenses: "Gastos",
      "waiting-list": "Lista de espera",
      exercises: "Ejercicios",
      room: "Sala de rehabilitación",
      reception: "Recepción",
      attendance: "Asistencias",
      groups: "Clases grupales",
      reports: "Reportes",
      administration: "Administración",
      settings: "Configuración",
    },
  },
  dental: {
    type: "dental",
    label: "Odontología",
    badge: "Dental",
    sidebarCaption: "Sistema odontológico",
    dashboardDescription: "Resumen operativo de la clínica dental con foco en agenda, pacientes y cobros.",
    settingsDescription: "Ajustes generales de la clínica dental y módulos comunes ya habilitados.",
    enabledModules: [
      "dashboard",
      "agenda",
      "patients",
      "sessions",
      "plans",
      "payments",
      "expenses",
      "professionals",
      "waiting-list",
      "supplies",
      "room",
      "reception",
      "attendance",
      "groups",
      "reports",
      "administration",
      "settings",
    ],
    moduleLabels: {
      dashboard: "Dashboard",
      patients: "Pacientes",
      odontology: "Odontología",
      supplies: "Insumos",
      agenda: "Agenda",
      professionals: "Profesionales",
      sessions: "Sesiones",
      payments: "Pagos",
      plans: "Tratamientos",
      expenses: "Gastos",
      "waiting-list": "Lista de espera",
      exercises: "Ejercicios",
      room: "Sala de atención",
      reception: "Recepción",
      attendance: "Asistencias",
      groups: "Clases grupales",
      reports: "Reportes",
      administration: "Administración",
      settings: "Configuración",
    },
  },
}

export function normalizeClinicType(value: string | null | undefined): ClinicType {
  return value === "dental" ? "dental" : "physio"
}

export function getClinicSpecialtyConfig(clinicType: string | null | undefined): ClinicSpecialtyConfig {
  return clinicSpecialtyConfig[normalizeClinicType(clinicType)]
}

export function clinicSupportsModule(
  clinicType: string | null | undefined,
  moduleId: ClinicModuleId,
): boolean {
  return getClinicSpecialtyConfig(clinicType).enabledModules.includes(moduleId)
}

export function getClinicModuleLabel(
  clinicType: string | null | undefined,
  moduleId: ClinicModuleId,
): string {
  return getClinicSpecialtyConfig(clinicType).moduleLabels[moduleId]
}
