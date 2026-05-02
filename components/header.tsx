"use client"

import { usePathname } from "next/navigation"
import { Bell } from "lucide-react"
import { SidebarTrigger } from "@/components/ui/sidebar"
import { Separator } from "@/components/ui/separator"
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { useClinic } from "@/lib/store"
import { format } from "date-fns"
import { getClinicModuleLabel } from "@/lib/clinic-specialties"

export function Header() {
  const pathname = usePathname()
  const { clinic, appointments, patients, branches } = useClinic()

  const segments = pathname.split("/").filter(Boolean)

  const today = format(new Date(), "yyyy-MM-dd")
  const todayAppointments = appointments.filter(
    (a) => a.date === today && a.status === "programado"
  )
  const todayCount = todayAppointments.length

  const getPatientName = (appointment: (typeof todayAppointments)[number]) => {
    if (appointment.patientId) {
      const patient = patients.find((p) => p.id === appointment.patientId)
      if (patient) {
        return `${patient.firstName} ${patient.lastName}`
      }
    }

    const guestName = [appointment.requesterFirstName, appointment.requesterLastName].filter(Boolean).join(" ").trim()
    return guestName || "Paciente"
  }

  const getBranchName = (branchId?: string) => {
    if (!branchId) return "Sin sucursal"
    const branch = branches.find((b) => b.id === branchId)
    return branch?.name ?? "Sin sucursal"
  }

  const getRouteLabel = (segment: string) => {
    const routeLabels: Record<string, string> = {
      dashboard: getClinicModuleLabel(clinic.clinicType, "dashboard"),
      pacientes: getClinicModuleLabel(clinic.clinicType, "patients"),
      odontologia: getClinicModuleLabel(clinic.clinicType, "odontology"),
      agenda: getClinicModuleLabel(clinic.clinicType, "agenda"),
      sesiones: getClinicModuleLabel(clinic.clinicType, "sessions"),
      pagos: getClinicModuleLabel(clinic.clinicType, "payments"),
      planes: getClinicModuleLabel(clinic.clinicType, "plans"),
      gastos: getClinicModuleLabel(clinic.clinicType, "expenses"),
      "lista-espera": getClinicModuleLabel(clinic.clinicType, "waiting-list"),
      ejercicios: getClinicModuleLabel(clinic.clinicType, "exercises"),
      reportes: getClinicModuleLabel(clinic.clinicType, "reports"),
      configuracion: getClinicModuleLabel(clinic.clinicType, "settings"),
      nuevo: "Nuevo paciente",
    }

    return routeLabels[segment] || segment
  }

  return (
    <header className="flex h-14 items-center gap-3 border-b bg-card px-4">
      <SidebarTrigger className="-ml-1" />
      <Separator orientation="vertical" className="mr-1 h-4" />
      <Breadcrumb className="flex-1">
        <BreadcrumbList>
          {segments.map((segment, index) => {
            const isLast = index === segments.length - 1
            const label = getRouteLabel(segment)
            const href = "/" + segments.slice(0, index + 1).join("/")

            return (
              <BreadcrumbItem key={segment}>
                {index > 0 && <BreadcrumbSeparator />}
                {isLast ? (
                  <BreadcrumbPage>{label}</BreadcrumbPage>
                ) : (
                  <BreadcrumbLink href={href}>{label}</BreadcrumbLink>
                )}
              </BreadcrumbItem>
            )
          })}
        </BreadcrumbList>
      </Breadcrumb>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon" className="relative">
            <Bell className="h-4 w-4" />
            <span className="sr-only">
              Ver turnos de hoy
            </span>
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-80">
          <DropdownMenuLabel>Turnos de hoy</DropdownMenuLabel>
          <DropdownMenuSeparator />
          {todayCount === 0 ? (
            <DropdownMenuItem disabled>
              No hay turnos programados para hoy
            </DropdownMenuItem>
          ) : (
            todayAppointments
              .sort((a, b) => a.startTime.localeCompare(b.startTime))
              .slice(0, 8)
              .map((appointment) => (
              <DropdownMenuItem key={appointment.id} className="flex flex-col items-start gap-0.5">
                <span className="font-medium">{getPatientName(appointment)}</span>
                <span className="text-xs text-muted-foreground">
                  {appointment.startTime} - {appointment.endTime} | {appointment.type}
                </span>
                <span className="text-xs text-muted-foreground">
                  Sucursal: {getBranchName(appointment.branchId)}
                </span>
              </DropdownMenuItem>
            ))
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    </header>
  )
}
