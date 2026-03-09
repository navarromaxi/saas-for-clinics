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
import { Badge } from "@/components/ui/badge"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { useClinic } from "@/lib/store"
import { format, addDays } from "date-fns"

const routeLabels: Record<string, string> = {
  dashboard: "Dashboard",
  pacientes: "Pacientes",
  agenda: "Agenda",
  sesiones: "Sesiones",
  pagos: "Pagos",
  gastos: "Gastos",
  "lista-espera": "Lista de espera",
  ejercicios: "Ejercicios",
  reportes: "Reportes",
  configuracion: "Configuracion",
  nuevo: "Nuevo paciente",
}

export function Header() {
  const pathname = usePathname()
  const { appointments, patients } = useClinic()

  const segments = pathname.split("/").filter(Boolean)

  const tomorrow = format(addDays(new Date(), 1), "yyyy-MM-dd")
  const tomorrowAppointments = appointments.filter(
    (a) => a.date === tomorrow && a.status === "programado"
  )
  const alertCount = tomorrowAppointments.length

  const getPatientName = (patientId: string) => {
    const patient = patients.find((p) => p.id === patientId)
    return patient ? `${patient.firstName} ${patient.lastName}` : "Paciente"
  }

  return (
    <header className="flex h-14 items-center gap-3 border-b bg-card px-4">
      <SidebarTrigger className="-ml-1" />
      <Separator orientation="vertical" className="mr-1 h-4" />
      <Breadcrumb className="flex-1">
        <BreadcrumbList>
          {segments.map((segment, index) => {
            const isLast = index === segments.length - 1
            const label = routeLabels[segment] || segment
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
            {alertCount > 0 && (
              <Badge className="absolute -top-1 -right-1 h-5 min-w-5 items-center justify-center rounded-full px-1 text-[10px]">
                {alertCount}
              </Badge>
            )}
            <span className="sr-only">
              {alertCount} turnos programados para manana
            </span>
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-80">
          <DropdownMenuLabel>Notificaciones</DropdownMenuLabel>
          <DropdownMenuSeparator />
          {alertCount === 0 ? (
            <DropdownMenuItem disabled>
              No hay turnos programados para manana
            </DropdownMenuItem>
          ) : (
            tomorrowAppointments.slice(0, 8).map((appointment) => (
              <DropdownMenuItem key={appointment.id} className="flex flex-col items-start gap-0.5">
                <span className="font-medium">{getPatientName(appointment.patientId)}</span>
                <span className="text-xs text-muted-foreground">
                  {appointment.startTime} - {appointment.endTime} | {appointment.type}
                </span>
              </DropdownMenuItem>
            ))
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    </header>
  )
}
