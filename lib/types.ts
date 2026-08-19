export type SubscriptionPlan = "basic" | "premium"
export type ClinicType = "physio" | "dental"
export type DentalToothStatus = "sana" | "caries" | "restauracion" | "ausente" | "implante" | "endodoncia" | "corona" | "otro"
export type DentalToothSurface = "mesial" | "distal" | "vestibular" | "lingual" | "oclusal"
export type DentalTreatmentStatus = "presupuestado" | "cancelado"
export type DentalTreatmentScope = "pieza" | "cuadrante" | "arcada" | "general"
export type SupplyCategory = "consumible" | "instrumental" | "esterilizacion" | "proteccion" | "ortodoncia" | "otros"
export type SupplyUnit = "unidad" | "caja" | "ml" | "g" | "par" | "kit"
export type SupplyMovementType = "ingreso" | "egreso" | "ajuste"

export interface Professional {
  id: string
  clinicId: string
  firstName: string
  lastName: string
  role: string
  specialty?: string
  phone?: string
  email?: string
  notes?: string
  isActive: boolean
  createdAt: string
  updatedAt: string
}

export interface Supply {
  id: string
  clinicId: string
  branchId?: string
  name: string
  category: SupplyCategory
  unit: SupplyUnit
  currentStock: number
  minimumStock: number
  unitCost?: number
  supplier?: string
  description?: string
  isActive: boolean
  createdAt: string
  updatedAt: string
}

export interface SupplyMovement {
  id: string
  clinicId: string
  supplyId: string
  branchId?: string
  type: SupplyMovementType
  quantity: number
  previousStock: number
  newStock: number
  unitCost?: number
  notes?: string
  date: string
  createdAt: string
}

export interface DentalToothRecord {
  tooth: string
  status: DentalToothStatus
  customStatusLabel?: string
  surfaces?: DentalToothSurface[]
  notes?: string
}

export interface DentalTreatmentRecord {
  id: string
  planId?: string
  planName: string
  tooth?: string
  status: DentalTreatmentStatus
  amount: number
  notes?: string
  createdAt: string
}

export interface DentalConsultationSupplyUsage {
  supplyId: string
  supplyName: string
  quantity: number
  unit: SupplyUnit
  notes?: string
}

export interface DentalConsultationTreatment {
  linkedTreatmentId?: string
  planId?: string
  planName: string
  tooth?: string
  amount: number
  notes?: string
  status: "presupuestado" | "cancelado"
}

export interface DentalConsultationPaymentSummary {
  chargedAmount: number
  pendingAmount: number
  paidPaymentId?: string
  pendingPaymentId?: string
}

export interface DentalConsultation {
  id: string
  clinicId: string
  branchId?: string
  patientId: string
  professionalName?: string
  date: string
  type: string
  chiefComplaint: string
  findings: string
  procedures: string
  recommendations: string
  notes: string
  odontogram: DentalToothRecord[]
  treatment?: DentalConsultationTreatment
  paymentSummary?: DentalConsultationPaymentSummary
  suppliesUsed?: DentalConsultationSupplyUsage[]
  createdAt: string
}

export interface Clinic {
  id: string
  name: string
  address: string
  phone: string
  email: string
  logo?: string
  subscriptionPlan: SubscriptionPlan
  clinicType: ClinicType
  schedule: WeekSchedule
}

export interface WeekSchedule {
  [day: string]: { start: string; end: string; enabled: boolean }
}

export interface Branch {
  id: string
  clinicId: string
  name: string
  onlineBookingSlug?: string
  googleCalendarId?: string
  googleCalendarSummary?: string
  googleCalendarConnected?: boolean
  onlineBookingEnabled?: boolean
  onlineBookingDepositAmount?: number
  onlineBookingSlotIntervalMinutes?: number
  onlineBookingCapacity?: number
  onlineBookingTerms?: string
  schedule: WeekSchedule
  isActive: boolean
  isPrimary: boolean
}

export interface Patient {
  id: string
  clinicId: string
  cedula: string
  firstName: string
  lastName: string
  email: string
  phone: string
  dateOfBirth: string
  gender: "masculino" | "femenino" | "otro"
  address: string
  occupation: string
  emergencyContact: { name: string; phone: string; relationship: string }
  medicalHistory: string
  allergies: string
  contraindications: string
  currentMedications: string
  diagnosis: string
  referredBy: string
  notes: string
  dentalChiefComplaint?: string
  dentalLastVisitDate?: string
  dentalHygieneLevel?: "buena" | "regular" | "deficiente"
  dentalOdontogram?: DentalToothRecord[]
  dentalTreatments?: DentalTreatmentRecord[]
  dentalOdontogramSummary?: string
  dentalTreatmentPlan?: string
  dentalObservations?: string
  attachments?: Attachment[]
  createdAt: string
  updatedAt: string
  status: "activo" | "inactivo" | "alta"
}

export interface PatientReport {
  id: string
  clinicId: string
  patientId: string
  date: string
  diagnosis: string
  additionalDetails: string
  attachments: Attachment[]
  createdAt: string
}

export interface Session {
  id: string
  patientId: string
  clinicId: string
  branchId?: string
  professionalName?: string
  exerciseCategoryId?: string
  exerciseSubcategoryId?: string
  date: string
  duration: number
  type: string
  notes: string
  templateUsed?: string
  objectives: string
  techniques: string
  evolution: string
  measurements: SessionMeasurement[]
  attachments: Attachment[]
  createdAt: string
}

export interface SessionMeasurement {
  id: string
  joint: string
  movement: string
  side: "izquierdo" | "derecho" | "bilateral"
  valueDegrees: number
  notes?: string
}

export interface Appointment {
  id: string
  patientId?: string
  clinicId: string
  branchId?: string
  professionalName?: string
  googleCalendarId?: string
  googleEventId?: string
  bookingSource?: "manual" | "online"
  requesterFirstName?: string
  requesterLastName?: string
  requesterPhone?: string
  reservationDepositAmount?: number
  reservationAcceptedTerms?: boolean
  reservationReceipt?: Attachment
  approvedAt?: string
  date: string
  startTime: string
  endTime: string
  status: "programado" | "pendiente_confirmacion" | "realizado" | "cancelado" | "no_asistio"
  type: string
  notes: string
}

export interface Payment {
  id: string
  patientId: string
  sessionId?: string
  clinicId: string
  branchId?: string
  paymentKind: "individual" | "cuponera"
  accountName?: string
  amount: number
  method: "efectivo" | "tarjeta" | "transferencia" | "seguro"
  cardType?: "credito" | "debito" | "otra"
  cardBrand?: string
  status: "pendiente" | "pagado" | "anulado"
  date: string
  description?: string
  packageSessionsTotal?: number
  linkedSessionIds?: string[]
  dentalTreatmentIds?: string[]
  attachments?: Attachment[]
}

export interface Expense {
  id: string
  clinicId: string
  branchId?: string
  date: string
  category: "alquiler" | "sueldos" | "insumos" | "servicios" | "equipamiento" | "marketing" | "otros"
  amount: number
  description: string
  notes?: string
}

export interface BillingPlan {
  id: string
  clinicId: string
  name: string
  planType: "sesion_individual" | "cuponera" | "evaluacion" | "control" | "otro"
  price: number
  sessionCount?: number
  description?: string
  dentalCategory?: string
  dentalScope?: DentalTreatmentScope
  dentalRequiresTooth?: boolean
  isActive: boolean
  createdAt: string
  updatedAt: string
}

export interface WaitingListEntry {
  id: string
  patientId?: string
  contactName?: string
  contactPhone?: string
  clinicId: string
  reason: string
  priority: "alta" | "media" | "baja"
  preferredDays: string[]
  preferredTime: string
  addedAt: string
  status: "esperando" | "contactado" | "asignado"
  notes: string
}

export interface Exercise {
  id: string
  clinicId: string
  name: string
  description: string
  detail?: string
  category: string
  subcategory?: string
  muscleGroup: string
  difficulty: "basico" | "intermedio" | "avanzado"
  instructions: string
  repetitions: string
  videoUrl?: string
  imageUrl?: string
}

export interface ExerciseCategory {
  id: string
  clinicId: string
  name: string
  sortOrder: number
  isActive: boolean
}

export interface ExerciseSubcategory {
  id: string
  clinicId: string
  categoryId: string
  name: string
  sortOrder: number
  isActive: boolean
}

export interface RoutineExerciseItem {
  exerciseId: string
  order: number
  prescription?: string
  videoUrl?: string
  sectionId?: string
  sectionTitle?: string
}

export interface Routine {
  id: string
  clinicId: string
  name: string
  description: string
  goal: string
  difficulty: "basico" | "intermedio" | "avanzado"
  exerciseItems: RoutineExerciseItem[]
  createdAt: string
  updatedAt: string
}

export interface Attachment {
  id: string
  name: string
  type: "pdf" | "image"
  url: string
  storagePath?: string
  uploadedAt: string
}

export interface SessionTemplate {
  id: string
  name: string
  objectives: string
  techniques: string
  notes: string
}

export interface SessionType {
  id: string
  clinicId: string
  name: string
  isActive: boolean
  sortOrder: number
}

export type AppointmentStatus = Appointment["status"]
export type PaymentStatus = Payment["status"]
export type PaymentMethod = Payment["method"]
export type ExpenseCategory = Expense["category"]
export type BillingPlanType = BillingPlan["planType"]
export type PatientStatus = Patient["status"]
export type WaitingListStatus = WaitingListEntry["status"]
export type Priority = WaitingListEntry["priority"]
export type Difficulty = Exercise["difficulty"]
export type SupplyStatus = "sin_stock" | "bajo_stock" | "ok"
