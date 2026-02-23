"use client"

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts"
import { useClinic } from "@/lib/store"
import { format, subWeeks, startOfWeek, addDays } from "date-fns"
import { es } from "date-fns/locale"

export function SessionsChart() {
  const { sessions } = useClinic()

  const chartData = Array.from({ length: 6 }, (_, i) => {
    const weekStart = startOfWeek(subWeeks(new Date(), 5 - i), { weekStartsOn: 1 })
    const weekEnd = addDays(weekStart, 6)
    const count = sessions.filter((s) => {
      const d = s.date
      return d >= format(weekStart, "yyyy-MM-dd") && d <= format(weekEnd, "yyyy-MM-dd")
    }).length
    return {
      week: format(weekStart, "dd MMM", { locale: es }),
      sesiones: count,
    }
  })

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-base font-semibold">Sesiones por semana</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="h-[220px]">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} barSize={32}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" />
              <XAxis dataKey="week" tick={{ fontSize: 12 }} tickLine={false} axisLine={false} />
              <YAxis tick={{ fontSize: 12 }} tickLine={false} axisLine={false} allowDecimals={false} />
              <Tooltip
                contentStyle={{
                  backgroundColor: "hsl(var(--card))",
                  border: "1px solid hsl(var(--border))",
                  borderRadius: "8px",
                  fontSize: "13px",
                }}
              />
              <Bar dataKey="sesiones" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </CardContent>
    </Card>
  )
}
