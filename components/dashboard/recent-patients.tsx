"use client"

import Link from "next/link"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { StatusBadge } from "@/components/shared/status-badge"
import { useClinic } from "@/lib/store"

export function RecentPatients() {
  const { patients } = useClinic()

  const recentPatients = [...patients]
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, 5)

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between pb-3">
        <CardTitle className="text-base font-semibold">Pacientes recientes</CardTitle>
        <Link href="/pacientes" className="text-sm text-primary hover:underline">
          Ver todos
        </Link>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {recentPatients.map((patient) => (
          <Link
            key={patient.id}
            href={`/pacientes/${patient.id}`}
            className="flex items-center gap-3 rounded-lg p-2 transition-colors hover:bg-muted"
          >
            <Avatar className="h-9 w-9">
              <AvatarFallback className="bg-primary/10 text-primary text-xs font-semibold">
                {patient.firstName[0]}{patient.lastName[0]}
              </AvatarFallback>
            </Avatar>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium truncate">
                {patient.firstName} {patient.lastName}
              </p>
              <p className="text-xs text-muted-foreground truncate">{patient.diagnosis}</p>
            </div>
            <StatusBadge status={patient.status} />
          </Link>
        ))}
      </CardContent>
    </Card>
  )
}
