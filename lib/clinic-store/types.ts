import type { Branch, Patient, PatientReport, Session, Appointment, Payment, Expense, BillingPlan, WaitingListEntry, Exercise, ExerciseCategory, ExerciseSubcategory, Routine, Clinic, SessionType, DentalConsultation, Professional, Supply, SupplyMovement, SessionTemplate } from "../types"

interface ClinicState {
  clinic: Clinic
  branches: Branch[]
  professionals: Professional[]
  supplies: Supply[]
  supplyMovements: SupplyMovement[]
  patients: Patient[]
  patientReports: PatientReport[]
  sessions: Session[]
  dentalConsultations: DentalConsultation[]
  appointments: Appointment[]
  payments: Payment[]
  expenses: Expense[]
  billingPlans: BillingPlan[]
  waitingList: WaitingListEntry[]
  exercises: Exercise[]
  exerciseCategories: ExerciseCategory[]
  exerciseSubcategories: ExerciseSubcategory[]
  routines: Routine[]
  templates: SessionTemplate[]
  sessionTypes: SessionType[]
  authReady: boolean
  dataReady: boolean
  bootstrapReady: boolean
  dataError: string | null
  appointmentRevision: number
  dataRevision: number
  isAuthenticated: boolean
  currentUser: { name: string; email: string; role: string }
}

interface ClinicActions {
  retryDataLoad: () => void
  refreshAdministrationData: () => Promise<void>
  refreshClinicData: () => Promise<void>
  // Auth
  login: (email: string, password: string) => Promise<{ ok: boolean; error?: string }>
  logout: () => Promise<void>
  // Patients
  addPatient: (patient: Omit<Patient, "id" | "clinicId" | "createdAt" | "updatedAt">) => Promise<Patient>
  updatePatient: (id: string, data: Partial<Patient>) => Promise<void>
  deletePatient: (id: string) => Promise<void>
  getPatient: (id: string) => Patient | undefined
  searchPatients: (query: string) => Patient[]
  addPatientReport: (report: Omit<PatientReport, "id" | "clinicId" | "createdAt">) => Promise<PatientReport>
  getPatientReports: (patientId: string) => PatientReport[]
  // Sessions
  addSession: (session: Omit<Session, "id" | "clinicId" | "createdAt">) => Promise<Session>
  updateSession: (id: string, data: Partial<Session>) => Promise<void>
  deleteSession: (id: string) => Promise<void>
  getPatientSessions: (patientId: string) => Session[]
  addSessionType: (data: Omit<SessionType, "id" | "clinicId">) => Promise<SessionType>
  updateSessionType: (id: string, data: Partial<SessionType>) => Promise<void>
  deleteSessionType: (id: string) => Promise<void>
  addDentalConsultation: (consultation: Omit<DentalConsultation, "id" | "clinicId" | "createdAt">) => Promise<DentalConsultation>
  updateDentalConsultation: (id: string, data: Partial<DentalConsultation>) => Promise<void>
  deleteDentalConsultation: (id: string) => Promise<void>
  getPatientDentalConsultations: (patientId: string) => DentalConsultation[]
  // Branches
  addBranch: (branch: Omit<Branch, "id" | "clinicId">) => Promise<Branch>
  updateBranch: (id: string, data: Partial<Branch>) => Promise<void>
  // Professionals
  addProfessional: (professional: Omit<Professional, "id" | "clinicId" | "createdAt" | "updatedAt">) => Promise<Professional>
  updateProfessional: (id: string, data: Partial<Professional>) => Promise<void>
  deleteProfessional: (id: string) => Promise<void>
  // Supplies
  addSupply: (supply: Omit<Supply, "id" | "clinicId" | "createdAt" | "updatedAt">) => Promise<Supply>
  updateSupply: (id: string, data: Partial<Supply>) => Promise<void>
  deleteSupply: (id: string) => Promise<void>
  addSupplyMovement: (movement: Omit<SupplyMovement, "id" | "clinicId" | "createdAt">) => Promise<SupplyMovement>
  // Appointments
  addAppointment: (appointment: Omit<Appointment, "id" | "clinicId">) => Promise<Appointment>
  updateAppointment: (id: string, data: Partial<Appointment>) => Promise<void>
  deleteAppointment: (id: string) => Promise<void>
  getAppointmentsByDate: (date: string) => Appointment[]
  // Payments
  addPayment: (payment: Omit<Payment, "id" | "clinicId">) => Promise<Payment>
  updatePayment: (id: string, data: Partial<Payment>) => Promise<void>
  deletePayment: (id: string) => Promise<void>
  assignSessionToPackage: (sessionId: string, paymentId?: string) => Promise<void>
  getPatientPayments: (patientId: string) => Payment[]
  // Expenses
  addExpense: (expense: Omit<Expense, "id" | "clinicId">) => Promise<Expense>
  updateExpense: (id: string, data: Partial<Expense>) => Promise<void>
  deleteExpense: (id: string) => Promise<void>
  addBillingPlan: (plan: Omit<BillingPlan, "id" | "clinicId" | "createdAt" | "updatedAt">) => Promise<BillingPlan>
  updateBillingPlan: (id: string, data: Partial<BillingPlan>) => Promise<void>
  deleteBillingPlan: (id: string) => Promise<void>
  // Waiting List
  addToWaitingList: (entry: Omit<WaitingListEntry, "id" | "clinicId" | "addedAt">) => Promise<WaitingListEntry>
  updateWaitingListEntry: (id: string, data: Partial<WaitingListEntry>) => Promise<void>
  removeFromWaitingList: (id: string) => Promise<void>
  // Exercises
  addExercise: (exercise: Omit<Exercise, "id" | "clinicId">) => Promise<Exercise>
  updateExercise: (id: string, data: Partial<Exercise>) => Promise<void>
  deleteExercise: (id: string) => Promise<void>
  addExerciseCategory: (data: Omit<ExerciseCategory, "id" | "clinicId">) => Promise<ExerciseCategory>
  updateExerciseCategory: (id: string, data: Partial<ExerciseCategory>) => Promise<void>
  addExerciseSubcategory: (data: Omit<ExerciseSubcategory, "id" | "clinicId">) => Promise<ExerciseSubcategory>
  updateExerciseSubcategory: (id: string, data: Partial<ExerciseSubcategory>) => Promise<void>
  // Routines
  addRoutine: (routine: Omit<Routine, "id" | "clinicId" | "createdAt" | "updatedAt">) => Promise<Routine>
  updateRoutine: (id: string, data: Partial<Routine>) => Promise<void>
  deleteRoutine: (id: string) => Promise<void>
  // Clinic
  updateClinic: (data: Partial<Clinic>) => Promise<void>
  updateCurrentUser: (data: Partial<{ name: string; email: string; role: string }>) => Promise<void>
}

export type ClinicContextType = ClinicState & ClinicActions
