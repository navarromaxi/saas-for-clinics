"use client"

import { useEffect } from "react"
import { useRouter } from "next/navigation"
import { SidebarProvider, SidebarInset } from "@/components/ui/sidebar"
import { AppSidebar } from "@/components/app-sidebar"
import { Header } from "@/components/header"
import { ClinicProvider, useClinic } from "@/lib/store"

function DashboardShell({ children }: { children: React.ReactNode }) {
  const { authReady, isAuthenticated } = useClinic()
  const router = useRouter()

  useEffect(() => {
    if (authReady && !isAuthenticated) {
      router.push("/login")
    }
  }, [authReady, isAuthenticated, router])

  if (!authReady || !isAuthenticated) return null

  return (
    <SidebarProvider>
      <AppSidebar />
      <SidebarInset>
        <Header />
        <main className="flex-1 overflow-auto p-4 md:p-6">
          {children}
        </main>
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
