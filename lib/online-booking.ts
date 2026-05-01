import type { Appointment, Branch } from "@/lib/types"

export type BookableSlot = {
  startTime: string
  endTime: string
  availableCapacity: number
  totalCapacity: number
}

const ACTIVE_BOOKING_STATUSES: Appointment["status"][] = [
  "programado",
  "pendiente_confirmacion",
  "realizado",
]

function toMinutes(value: string) {
  const [hour = "0", minute = "0"] = value.split(":")
  return Number(hour) * 60 + Number(minute)
}

function toTime(minutes: number) {
  const hour = Math.floor(minutes / 60)
  const minute = minutes % 60
  return `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`
}

export function getBranchBookingConfig(branch: Branch) {
  return {
    intervalMinutes: branch.onlineBookingSlotIntervalMinutes ?? 30,
    capacity: Math.max(1, branch.onlineBookingCapacity ?? 1),
    depositAmount: Math.max(0, branch.onlineBookingDepositAmount ?? 500),
  }
}

export function isBranchBookable(branch: Branch) {
  return Boolean(branch.isActive && branch.onlineBookingEnabled)
}

export function getBookableSlotsForBranch(
  branch: Branch,
  date: string,
  appointments: Appointment[],
): BookableSlot[] {
  if (!isBranchBookable(branch)) return []

  const currentDate = new Date(`${date}T00:00:00`)
  if (Number.isNaN(currentDate.getTime())) return []

  const dayKeys = ["domingo", "lunes", "martes", "miercoles", "jueves", "viernes", "sabado"] as const
  const daySchedule = branch.schedule[dayKeys[currentDate.getDay()]]
  if (!daySchedule?.enabled) return []

  const { intervalMinutes, capacity } = getBranchBookingConfig(branch)
  const startMinutes = toMinutes(daySchedule.start)
  const endMinutes = toMinutes(daySchedule.end)
  const relevantAppointments = appointments.filter(
    (appointment) =>
      appointment.date === date &&
      appointment.branchId === branch.id &&
      ACTIVE_BOOKING_STATUSES.includes(appointment.status),
  )

  const slots: BookableSlot[] = []

  for (let current = startMinutes; current + intervalMinutes <= endMinutes; current += intervalMinutes) {
    const slotStart = current
    const slotEnd = current + intervalMinutes

    const overlapping = relevantAppointments.filter((appointment) => {
      const appointmentStart = toMinutes(appointment.startTime)
      const appointmentEnd = toMinutes(appointment.endTime)
      return appointmentStart < slotEnd && appointmentEnd > slotStart
    }).length

    slots.push({
      startTime: toTime(slotStart),
      endTime: toTime(slotEnd),
      availableCapacity: Math.max(0, capacity - overlapping),
      totalCapacity: capacity,
    })
  }

  return slots
}
