"use client"

import { DollarSign, Clock, XCircle } from "lucide-react"
import { Card, CardContent } from "@/components/ui/card"

interface PaymentSummaryProps {
  totalPaid: number
  totalPending: number
  totalVoided: number
}

export function PaymentSummary({ totalPaid, totalPending, totalVoided }: PaymentSummaryProps) {
  const items = [
    {
      label: "Cobrado",
      value: totalPaid,
      icon: DollarSign,
      color: "text-emerald-600",
      bg: "bg-emerald-50",
    },
    {
      label: "Pendiente",
      value: totalPending,
      icon: Clock,
      color: "text-amber-600",
      bg: "bg-amber-50",
    },
    {
      label: "Anulado",
      value: totalVoided,
      icon: XCircle,
      color: "text-rose-600",
      bg: "bg-rose-50",
    },
  ]

  return (
    <div className="grid gap-4 sm:grid-cols-3">
      {items.map((item) => (
        <Card key={item.label}>
          <CardContent className="flex items-center gap-4 p-4">
            <div className={`flex h-10 w-10 items-center justify-center rounded-lg ${item.bg}`}>
              <item.icon className={`h-5 w-5 ${item.color}`} />
            </div>
            <div>
              <p className="text-sm text-muted-foreground">{item.label}</p>
              <p className={`text-xl font-bold tabular-nums ${item.color}`}>
                ${item.value.toLocaleString("es-AR")}
              </p>
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  )
}
