export type ClinicResource =
  | `patient:${string}`
  | "patients" | "professionals" | "supplies" | "supplyMovements"
  | "patientReports" | "sessions" | "dentalConsultations" | "appointments"
  | "payments" | "expenses" | "billingPlans" | "waitingList"
  | "exercises" | "taxonomy" | "routines" | "templates" | "sessionTypes"

// Include dependencies of dialogs and forms, not only the page's visible table.
export function resourcesForRoute(pathname: string, dental: boolean): ClinicResource[] {
  const route = pathname.split("/").filter(Boolean)[0]
  switch (route) {
    case "dashboard": return ["patients", "appointments", "sessions"]
    case "pacientes":
      if (pathname === "/pacientes" || pathname === "/pacientes/" || pathname === "/pacientes/nuevo") return []
      return dental
        ? [`patient:${pathname.split("/")[2]}`, "appointments", "payments", "patientReports", "dentalConsultations", "billingPlans"]
        : [`patient:${pathname.split("/")[2]}`, "appointments", "payments", "patientReports", "sessions", "taxonomy"]
    case "agenda": return ["patients", "professionals", "sessionTypes"]
    case "pagos": return ["patients", "payments", "sessions"]
    case "sesiones": return dental
      ? ["patients", "professionals", "supplies", "payments", "billingPlans", "dentalConsultations"]
      : ["patients", "professionals", "supplies", "payments", "sessions", "templates", "sessionTypes", "taxonomy"]
    case "odontologia": return ["patients", "appointments", "billingPlans"]
    case "gastos": return ["expenses"]
    case "planes": return ["billingPlans"]
    case "profesionales": return ["professionals"]
    case "insumos": return ["supplies", "supplyMovements"]
    case "lista-espera": return ["patients", "waitingList"]
    case "ejercicios": return ["exercises", "taxonomy", "routines"]
    case "sala":
    case "sala-admin": return ["patients", "routines", "exercises"]
    case "grupos": return ["patients", "professionals"]
    case "recepcion": return ["patients", "appointments", "payments"]
    case "asistencias": return ["appointments"]
    case "administracion": return ["billingPlans"]
    case "configuracion": return dental ? ["sessionTypes"] : ["templates", "taxonomy", "sessionTypes"]
    // Reports and the patient list own their filtered queries.
    default: return []
  }
}

/** Share in-flight requests and retain successful loads for this provider session.
 * Failed resources are evicted, so retry does not refetch successful siblings.
 */
export function createResourceLoader<Key extends string>() {
  const requests = new Map<Key, Promise<void>>()
  return {
    load(keys: readonly Key[], fetchResource: (key: Key) => Promise<void>) {
      return Promise.all(keys.map((key) => {
        const existing = requests.get(key)
        if (existing) return existing
        const request = Promise.resolve().then(() => fetchResource(key)).catch((error: unknown) => {
          requests.delete(key)
          throw error
        })
        requests.set(key, request)
        return request
      }))
    },
  }
}
