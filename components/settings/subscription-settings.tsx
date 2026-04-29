"use client"

import { Crown, MessageCircle, Sparkles } from "lucide-react"
import { useClinic } from "@/lib/store"
import { canUseOnlineBooking, getBranchLimitForPlan, getSubscriptionPlanLabel } from "@/lib/subscription"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"

export function SubscriptionSettings() {
  const { clinic, branches } = useClinic()
  const branchLimit = getBranchLimitForPlan(clinic.subscriptionPlan)
  const onlineBookingEnabled = canUseOnlineBooking(clinic.subscriptionPlan)

  return (
    <Card>
      <CardHeader>
        <div className="flex items-start justify-between gap-3">
          <div>
            <CardTitle>Suscripcion</CardTitle>
            <CardDescription>Define que funciones premium puede usar esta clinica.</CardDescription>
          </div>
          <Badge variant={clinic.subscriptionPlan === "premium" ? "default" : "secondary"}>
            {getSubscriptionPlanLabel(clinic.subscriptionPlan)}
          </Badge>
        </div>
      </CardHeader>
      <CardContent className="grid gap-3">
        <div className="flex items-start gap-3 rounded-lg border p-3">
          <div className="rounded-full bg-primary/10 p-2 text-primary">
            <Crown className="h-4 w-4" />
          </div>
          <div className="space-y-1">
            <p className="font-medium">Sucursales incluidas</p>
            <p className="text-sm text-muted-foreground">
              {branchLimit === null
                ? `Plan Premium activo. La clinica ya puede crear mas de 2 sucursales. Hoy tiene ${branches.length}.`
                : `Plan Basico activo. Puede crear hasta ${branchLimit} sucursales. Hoy tiene ${branches.length}.`}
            </p>
          </div>
        </div>

        <div className="flex items-start gap-3 rounded-lg border p-3">
          <div className="rounded-full bg-primary/10 p-2 text-primary">
            <Sparkles className="h-4 w-4" />
          </div>
          <div className="space-y-1">
            <p className="font-medium">Reserva online para pacientes</p>
            <p className="text-sm text-muted-foreground">
              {onlineBookingEnabled
                ? "Habilitada para esta clinica cuando implementemos el modulo de autotoma de turnos."
                : "Disponible solo en Premium. El plan Basico mantiene la agenda interna actual."}
            </p>
          </div>
        </div>

        <div className="flex items-start gap-3 rounded-lg border p-3">
          <div className="rounded-full bg-primary/10 p-2 text-primary">
            <MessageCircle className="h-4 w-4" />
          </div>
          <div className="space-y-1">
            <p className="font-medium">Soporte comercial</p>
            <p className="text-sm text-muted-foreground">
              {clinic.subscriptionPlan === "premium"
                ? "Usted ya cuenta con un plan Premium. Si desea modificar o anular su suscripcion, contacte con soporte al +598 97 323 916."
                : "Si desea activar su plan Premium, contacte con soporte al +598 97 323 916."}
            </p>
          </div>
        </div>
      </CardContent>
    </Card>
  )
}
