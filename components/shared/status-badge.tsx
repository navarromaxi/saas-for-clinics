import { Badge } from "@/components/ui/badge"
import { cn } from "@/lib/utils"

type StatusVariant = "default" | "success" | "warning" | "destructive" | "secondary" | "outline"

const statusConfig: Record<string, { label: string; variant: StatusVariant; className?: string }> = {
  // Appointment statuses
  programado: { label: "Programado", variant: "default" },
  realizado: { label: "Realizado", variant: "secondary", className: "bg-emerald-50 text-emerald-700 border-emerald-200" },
  cancelado: { label: "Cancelado", variant: "destructive" },
  no_asistio: { label: "No asistio", variant: "secondary", className: "bg-gray-100 text-gray-600 border-gray-200" },
  // Patient statuses
  activo: { label: "Activo", variant: "secondary", className: "bg-emerald-50 text-emerald-700 border-emerald-200" },
  inactivo: { label: "Inactivo", variant: "secondary", className: "bg-gray-100 text-gray-600 border-gray-200" },
  alta: { label: "Alta", variant: "secondary", className: "bg-sky-50 text-sky-700 border-sky-200" },
  // Payment statuses
  pendiente: { label: "Pendiente", variant: "secondary", className: "bg-amber-50 text-amber-700 border-amber-200" },
  pagado: { label: "Pagado", variant: "secondary", className: "bg-emerald-50 text-emerald-700 border-emerald-200" },
  anulado: { label: "Anulado", variant: "destructive" },
  // Waiting list statuses
  esperando: { label: "Esperando", variant: "secondary", className: "bg-amber-50 text-amber-700 border-amber-200" },
  contactado: { label: "Contactado", variant: "secondary", className: "bg-sky-50 text-sky-700 border-sky-200" },
  asignado: { label: "Asignado", variant: "secondary", className: "bg-emerald-50 text-emerald-700 border-emerald-200" },
  // Priority
  alta_priority: { label: "Alta", variant: "destructive" },
  media: { label: "Media", variant: "secondary", className: "bg-amber-50 text-amber-700 border-amber-200" },
  baja: { label: "Baja", variant: "secondary", className: "bg-gray-100 text-gray-600 border-gray-200" },
  // Difficulty
  basico: { label: "Basico", variant: "secondary", className: "bg-emerald-50 text-emerald-700 border-emerald-200" },
  intermedio: { label: "Intermedio", variant: "secondary", className: "bg-amber-50 text-amber-700 border-amber-200" },
  avanzado: { label: "Avanzado", variant: "secondary", className: "bg-rose-50 text-rose-700 border-rose-200" },
}

interface StatusBadgeProps {
  status: string
  type?: "priority"
  className?: string
}

export function StatusBadge({ status, type, className }: StatusBadgeProps) {
  const key = type === "priority" && status === "alta" ? "alta_priority" : status
  const config = statusConfig[key] || { label: status, variant: "outline" as StatusVariant }

  return (
    <Badge
      variant={config.variant === "default" ? "default" : config.variant === "destructive" ? "destructive" : "outline"}
      className={cn(
        "text-xs font-medium",
        config.variant === "default" && "bg-primary text-primary-foreground",
        config.className,
        className,
      )}
    >
      {config.label}
    </Badge>
  )
}
