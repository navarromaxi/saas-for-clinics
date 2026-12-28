"use client"

import { useEffect } from "react"
import { useRouter } from "next/navigation"
import { SidebarProvider, SidebarInset } from "@/components/ui/sidebar"
import { AppSidebar } from "@/components/app-sidebar"
import { Header } from "@/components/header"
import { ClinicProvider, useClinic } from "@/lib/store"
import { ClinicAssistantWidget } from "@/components/assistant/clinic-assistant-widget"

function DashboardShell({ children }: { children: React.ReactNode }) {
  const { authReady, dataReady, isAuthenticated } = useClinic()
  const router = useRouter()

  useEffect(() => {
    if (authReady && !isAuthenticated) {
      router.push("/login")
    }
  }, [authReady, isAuthenticated, router])

  if (!authReady) return null

  if (authReady && !isAuthenticated) return null

  if (!dataReady) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[radial-gradient(circle_at_top,_rgba(13,148,136,0.12),_transparent_35%),linear-gradient(180deg,_#f8fafc_0%,_#eef2f7_100%)]">
        <div className="rounded-2xl border border-white/70 bg-white/80 px-8 py-10 text-center shadow-lg backdrop-blur">
          <div className="mx-auto mb-4 h-10 w-10 animate-pulse rounded-full bg-primary/15" />
          <p className="text-lg font-semibold text-foreground">Cargando información</p>
          <p className="mt-1 text-sm text-muted-foreground">Preparando la clínica y sus módulos.</p>
        </div>
      </div>
    )
  }

  return (
    <SidebarProvider>
      <AppSidebar />
      <SidebarInset>
        <Header />
        <main className="flex-1 overflow-auto p-4 md:p-6">
          {children}
        </main>
        <ClinicAssistantWidget />
      </SidebarInset>
    </SidebarProvider>
  )
}

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <ClinicProvider>
      <DashboardShell>{children}</DashboardShell>
    </ClinicProvider>
  )
}
