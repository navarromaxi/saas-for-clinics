"use client"

import Image from "next/image"

import Link from "next/link"
import { usePathname } from "next/navigation"
import {
  LayoutDashboard,
  Users,
  Smile,
  Package,
  CalendarDays,
  Stethoscope,
  ClipboardList,
  CreditCard,
  ReceiptText,
  Wallet,
  BarChart3,
  Clock,
  Dumbbell,
  Monitor,
  ScanLine,
  ClipboardCheck,
  UsersRound,
  Settings,
  LogOut,
  Activity,
} from "lucide-react"
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarSeparator,
} from "@/components/ui/sidebar"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { useClinic } from "@/lib/store"
import { clinicSupportsModule, getClinicModuleLabel, getClinicSpecialtyConfig, type ClinicModuleId } from "@/lib/clinic-specialties"

const navItems: Array<{ moduleId: ClinicModuleId; title: string; url: string; icon: React.ComponentType }> = [
  { moduleId: "dashboard", title: "Dashboard", url: "/dashboard", icon: LayoutDashboard },
  { moduleId: "patients", title: "Pacientes", url: "/pacientes", icon: Users },
  { moduleId: "odontology", title: "Odontología", url: "/odontologia", icon: Smile },
  { moduleId: "supplies", title: "Insumos", url: "/insumos", icon: Package },
  { moduleId: "agenda", title: "Agenda", url: "/agenda", icon: CalendarDays },
  { moduleId: "professionals", title: "Profesionales", url: "/profesionales", icon: Stethoscope },
  { moduleId: "sessions", title: "Sesiones", url: "/sesiones", icon: ClipboardList },
  { moduleId: "payments", title: "Pagos", url: "/pagos", icon: CreditCard },
  { moduleId: "plans", title: "Planes", url: "/planes", icon: ReceiptText },
  { moduleId: "expenses", title: "Gastos", url: "/gastos", icon: Wallet },
  { moduleId: "waiting-list", title: "Lista de espera", url: "/lista-espera", icon: Clock },
  { moduleId: "exercises", title: "Ejercicios", url: "/ejercicios", icon: Dumbbell },
  { moduleId: "room", title: "Sala de rehabilitación", url: "/sala", icon: Monitor },
  { moduleId: "reception", title: "Recepción", url: "/recepcion", icon: ScanLine },
  { moduleId: "attendance", title: "Asistencias", url: "/asistencias", icon: ClipboardCheck },
  { moduleId: "groups", title: "Clases grupales", url: "/grupos", icon: UsersRound },
  { moduleId: "reports", title: "Reportes", url: "/reportes", icon: BarChart3 },
]

const settingsItems: Array<{ moduleId: ClinicModuleId; title: string; url: string; icon: React.ComponentType }> = [
  { moduleId: "administration", title: "Administración", url: "/administracion", icon: ClipboardCheck },
  { moduleId: "settings", title: "Configuración", url: "/configuracion", icon: Settings },
]

export function AppSidebar() {
  const pathname = usePathname()
  const { clinic, currentUser, logout } = useClinic()
  const specialty = getClinicSpecialtyConfig(clinic.clinicType)
  const moduleOrder = specialty.enabledModules
  const visibleNavItems = navItems
    .filter((item) => clinicSupportsModule(clinic.clinicType, item.moduleId))
    .sort((a, b) => moduleOrder.indexOf(a.moduleId) - moduleOrder.indexOf(b.moduleId))
    .map((item) => ({ ...item, title: getClinicModuleLabel(clinic.clinicType, item.moduleId) }))
  const visibleSettingsItems = settingsItems
    .filter((item) => clinicSupportsModule(clinic.clinicType, item.moduleId))
    .map((item) => ({ ...item, title: getClinicModuleLabel(clinic.clinicType, item.moduleId) }))

  return (
    <Sidebar collapsible="icon" variant="sidebar">
      <SidebarHeader className="border-b border-sidebar-border">
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton size="lg" asChild>
              <Link href="/dashboard">
                <div className="flex h-8 w-8 items-center justify-center overflow-hidden rounded-lg bg-primary text-primary-foreground">
                  {clinic.logo ? (
                    <Image unoptimized width={192} height={192} src={clinic.logo} alt={`Logo de ${clinic.name}`} className="h-full w-full object-cover" />
                  ) : (
                    <Activity className="h-4 w-4" />
                  )}
                </div>
                <div className="flex flex-col gap-0.5 leading-none">
                  <span className="font-semibold text-sm">{clinic.name}</span>
                  <span className="text-xs text-muted-foreground">{specialty.sidebarCaption}</span>
                </div>
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel>Principal</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {visibleNavItems.map((item) => {
                const isActive = pathname === item.url || pathname.startsWith(item.url + "/")
                return (
                  <SidebarMenuItem key={item.title}>
                    <SidebarMenuButton
                      asChild
                      isActive={isActive}
                      tooltip={item.title}
                    >
                      <Link href={item.url}>
                        <item.icon />
                        <span>{item.title}</span>
                      </Link>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                )
              })}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
        <SidebarSeparator />
        <SidebarGroup>
          <SidebarGroupLabel>Sistema</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {visibleSettingsItems.map((item) => {
                const isActive = pathname === item.url
                return (
                  <SidebarMenuItem key={item.title}>
                    <SidebarMenuButton asChild isActive={isActive} tooltip={item.title}>
                      <Link href={item.url}>
                        <item.icon />
                        <span>{item.title}</span>
                      </Link>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                )
              })}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
      <SidebarFooter className="border-t border-sidebar-border">
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton size="lg">
              <Avatar className="h-8 w-8">
                <AvatarFallback className="bg-primary/10 text-primary text-xs font-semibold">
                  {currentUser.name.split(" ").map((n) => n[0]).join("").slice(0, 2)}
                </AvatarFallback>
              </Avatar>
              <div className="flex flex-col gap-0.5 leading-none">
                <span className="text-sm font-medium">{currentUser.name}</span>
                <span className="text-xs text-muted-foreground">{currentUser.role}</span>
              </div>
            </SidebarMenuButton>
          </SidebarMenuItem>
          <SidebarMenuItem>
            <SidebarMenuButton onClick={logout} tooltip="Cerrar sesión">
              <LogOut />
              <span>Cerrar sesión</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
    </Sidebar>
  )
}
