"use client"

import React, { createContext, useContext, useState, useCallback, useEffect } from "react"
import type {
  Branch,
  Patient,
  PatientReport,
  Session,
  Appointment,
  Payment,
  Expense,
  BillingPlan,
  WaitingListEntry,
  Exercise,
  ExerciseCategory,
  ExerciseSubcategory,
  Routine,
  Clinic,
  SessionType,
  DentalConsultation,
  Professional,
  Supply,
  SupplyMovement,
} from "./types"
import {
  mockClinic,
  mockBranches,
  mockProfessionals,
  mockSupplies,
  mockSupplyMovements,
  mockPatients,
  mockPatientReports,
  mockSessions,
  mockAppointments,
  mockPayments,
  mockWaitingList,
  mockExpenses,
  mockBillingPlans,
  mockExercises,
  defaultExerciseCategories,
  defaultExerciseSubcategories,
  mockRoutines,
  sessionTemplates as defaultTemplates,
  defaultSessionTypes,
} from "./mock-data"
import { normalizeOnlineBookingSlug } from "./online-booking-slug"
import type { SessionTemplate } from "./types"
import { getSupabaseClient, isSupabaseConfigured } from "./supabase/client"
import {
  createPatientInSupabase,
  deletePatientInSupabase,
  fetchPatientsFromSupabase,
  updatePatientInSupabase,
} from "./supabase/patients"
import {
  createSessionInSupabase,
  deleteSessionInSupabase,
  fetchSessionsFromSupabase,
  updateSessionInSupabase,
} from "./supabase/sessions"
import {
  createAppointmentInSupabase,
  deleteAppointmentInSupabase,
  fetchAppointmentsFromSupabase,
  updateAppointmentInSupabase,
} from "./supabase/appointments"
import {
  createPaymentInSupabase,
  deletePaymentInSupabase,
  fetchPaymentsFromSupabase,
  updatePaymentInSupabase,
} from "./supabase/payments"
import {
  createExpenseInSupabase,
  deleteExpenseInSupabase,
  fetchExpensesFromSupabase,
  updateExpenseInSupabase,
} from "./supabase/expenses"
import {
  createBillingPlanInSupabase,
  deleteBillingPlanInSupabase,
  fetchBillingPlansFromSupabase,
  updateBillingPlanInSupabase,
} from "./supabase/plans"
import {
  createWaitingListEntryInSupabase,
  deleteWaitingListEntryInSupabase,
  fetchWaitingListFromSupabase,
  updateWaitingListEntryInSupabase,
} from "./supabase/waiting-list"
import {
  createExerciseInSupabase,
  deleteExerciseInSupabase,
  fetchExercisesFromSupabase,
  updateExerciseInSupabase,
} from "./supabase/exercises"
import {
  createExerciseCategoryInSupabase,
  createExerciseSubcategoryInSupabase,
  ensureDefaultExerciseTaxonomyInSupabase,
  updateExerciseCategoryInSupabase,
  updateExerciseSubcategoryInSupabase,
} from "./supabase/exercise-taxonomy"
import {
  createRoutineInSupabase,
  deleteRoutineInSupabase,
  fetchRoutinesFromSupabase,
  updateRoutineInSupabase,
} from "./supabase/routines"
import { ensureDefaultSessionTemplatesInSupabase } from "./supabase/session-templates"
import { DEFAULT_DENTAL_BILLING_PLANS } from "./dental-plan-catalog"
import {
  createSessionTypeInSupabase,
  deleteSessionTypeInSupabase,
  ensureDefaultSessionTypesInSupabase,
  updateSessionTypeInSupabase,
} from "./supabase/session-types"
import { getCurrentClinicContext } from "./supabase/context"
import { isUserActive } from "./supabase/auth-access"
import { updateClinicInSupabase } from "./supabase/clinics"
import {
  createBranchInSupabase,
  fetchBranchesFromSupabase,
  updateBranchInSupabase,
} from "./supabase/branches"
import { fetchCurrentUserProfileFromSupabase, updateCurrentUserProfileInSupabase } from "./supabase/profile"
import { createPatientReportInSupabase, fetchPatientReportsFromSupabase } from "./supabase/patient-reports"
import { reassignSessionPackage } from "./payment-packages"
import { getBranchLimitForPlan } from "./subscription"
import { normalizeClinicType } from "./clinic-specialties"
import {
  createDentalConsultationInSupabase,
  deleteDentalConsultationInSupabase,
  fetchDentalConsultationsFromSupabase,
  updateDentalConsultationInSupabase,
} from "./supabase/dental-consultations"
import {
  createProfessionalInSupabase,
  deleteProfessionalInSupabase,
  fetchProfessionalsFromSupabase,
  updateProfessionalInSupabase,
} from "./supabase/professionals"
import {
  createSupplyInSupabase,
  createSupplyMovementInSupabase,
  deleteSupplyInSupabase,
  fetchSuppliesFromSupabase,
  fetchSupplyMovementsFromSupabase,
  updateSupplyInSupabase,
} from "./supabase/supplies"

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
  isAuthenticated: boolean
  currentUser: { name: string; email: string; role: string }
}

interface ClinicActions {
  refreshAdministrationData: () => Promise<void>
  refreshClinicData: () => Promise<void>
  // Auth
  login: (email: string, password: string) => Promise<{ ok: boolean; error?: string }>
  logout: () => Promise<void>
  // Patients
  addPatient: (patient: Omit<Patient, "id" | "clinicId" | "createdAt" | "updatedAt">) => Patient
  updatePatient: (id: string, data: Partial<Patient>) => void
  deletePatient: (id: string) => void
  getPatient: (id: string) => Patient | undefined
  searchPatients: (query: string) => Patient[]
  addPatientReport: (report: Omit<PatientReport, "id" | "clinicId" | "createdAt">) => Promise<PatientReport>
  getPatientReports: (patientId: string) => PatientReport[]
  // Sessions
  addSession: (session: Omit<Session, "id" | "clinicId" | "createdAt">) => Promise<Session>
  updateSession: (id: string, data: Partial<Session>) => void
  deleteSession: (id: string) => void
  getPatientSessions: (patientId: string) => Session[]
  addSessionType: (data: Omit<SessionType, "id" | "clinicId">) => SessionType
  updateSessionType: (id: string, data: Partial<SessionType>) => void
  deleteSessionType: (id: string) => void
  addDentalConsultation: (consultation: Omit<DentalConsultation, "id" | "clinicId" | "createdAt">) => Promise<DentalConsultation>
  updateDentalConsultation: (id: string, data: Partial<DentalConsultation>) => void
  deleteDentalConsultation: (id: string) => void
  getPatientDentalConsultations: (patientId: string) => DentalConsultation[]
  // Branches
  addBranch: (branch: Omit<Branch, "id" | "clinicId">) => Branch
  updateBranch: (id: string, data: Partial<Branch>) => void
  // Professionals
  addProfessional: (professional: Omit<Professional, "id" | "clinicId" | "createdAt" | "updatedAt">) => Professional
  updateProfessional: (id: string, data: Partial<Professional>) => void
  deleteProfessional: (id: string) => void
  // Supplies
  addSupply: (supply: Omit<Supply, "id" | "clinicId" | "createdAt" | "updatedAt">) => Supply
  updateSupply: (id: string, data: Partial<Supply>) => void
  deleteSupply: (id: string) => void
  addSupplyMovement: (movement: Omit<SupplyMovement, "id" | "clinicId" | "createdAt">) => Promise<SupplyMovement>
  // Appointments
  addAppointment: (appointment: Omit<Appointment, "id" | "clinicId">) => Promise<Appointment>
  updateAppointment: (id: string, data: Partial<Appointment>) => void
  deleteAppointment: (id: string) => void
  getAppointmentsByDate: (date: string) => Appointment[]
  // Payments
  addPayment: (payment: Omit<Payment, "id" | "clinicId">) => Payment
  updatePayment: (id: string, data: Partial<Payment>) => void
  deletePayment: (id: string) => void
  assignSessionToPackage: (sessionId: string, paymentId?: string) => void
  getPatientPayments: (patientId: string) => Payment[]
  // Expenses
  addExpense: (expense: Omit<Expense, "id" | "clinicId">) => Expense
  updateExpense: (id: string, data: Partial<Expense>) => void
  deleteExpense: (id: string) => void
  addBillingPlan: (plan: Omit<BillingPlan, "id" | "clinicId" | "createdAt" | "updatedAt">) => BillingPlan
  updateBillingPlan: (id: string, data: Partial<BillingPlan>) => void
  deleteBillingPlan: (id: string) => void
  // Waiting List
  addToWaitingList: (entry: Omit<WaitingListEntry, "id" | "clinicId" | "addedAt">) => WaitingListEntry
  updateWaitingListEntry: (id: string, data: Partial<WaitingListEntry>) => void
  removeFromWaitingList: (id: string) => void
  // Exercises
  addExercise: (exercise: Omit<Exercise, "id" | "clinicId">) => Exercise
  updateExercise: (id: string, data: Partial<Exercise>) => void
  deleteExercise: (id: string) => void
  addExerciseCategory: (data: Omit<ExerciseCategory, "id" | "clinicId">) => ExerciseCategory
  updateExerciseCategory: (id: string, data: Partial<ExerciseCategory>) => void
  addExerciseSubcategory: (data: Omit<ExerciseSubcategory, "id" | "clinicId">) => ExerciseSubcategory
  updateExerciseSubcategory: (id: string, data: Partial<ExerciseSubcategory>) => void
  // Routines
  addRoutine: (routine: Omit<Routine, "id" | "clinicId" | "createdAt" | "updatedAt">) => Routine
  updateRoutine: (id: string, data: Partial<Routine>) => void
  deleteRoutine: (id: string) => void
  // Clinic
  updateClinic: (data: Partial<Clinic>) => void
  updateCurrentUser: (data: Partial<{ name: string; email: string; role: string }>) => void
}

type ClinicContextType = ClinicState & ClinicActions

const ClinicContext = createContext<ClinicContextType | null>(null)

function generateId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`
}

function loadFromStorage<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback
  try {
    const stored = localStorage.getItem(`kinesioapp_${key}`)
    return stored ? JSON.parse(stored) : fallback
  } catch {
    return fallback
  }
}

function loadOptionalFromStorage<T>(key: string): T | undefined {
  if (typeof window === "undefined") return undefined
  try {
    const stored = localStorage.getItem(`kinesioapp_${key}`)
    return stored ? (JSON.parse(stored) as T) : undefined
  } catch {
    return undefined
  }
}

function hasStoredSnapshot(): boolean {
  if (typeof window === "undefined") return false
  return [
    "branches",
    "professionals",
    "patients",
    "appointments",
    "payments",
    "dentalConsultations",
    "billingPlans",
  ].some((key) => localStorage.getItem(`kinesioapp_${key}`) !== null)
}

function saveToStorage<T>(key: string, value: T): void {
  if (typeof window === "undefined") return
  try {
    localStorage.setItem(`kinesioapp_${key}`, JSON.stringify(value))
  } catch {
    // Storage full or not available
  }
}

function isUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)
}

function normalizeClinic(clinic: Clinic): Clinic {
  return {
    ...clinic,
    subscriptionPlan: clinic.subscriptionPlan === "basic" ? "basic" : "premium",
    clinicType: normalizeClinicType(clinic.clinicType),
  }
}

export function ClinicProvider({ children }: { children: React.ReactNode }) {
  const supabaseEnabled = isSupabaseConfigured()
  const cachedClinic = loadOptionalFromStorage<Clinic>("clinic")
  const cachedBranches = loadOptionalFromStorage<Branch[]>("branches")
  const cachedProfessionals = loadOptionalFromStorage<Professional[]>("professionals")
  const cachedSupplies = loadOptionalFromStorage<Supply[]>("supplies")
  const cachedSupplyMovements = loadOptionalFromStorage<SupplyMovement[]>("supplyMovements")
  const cachedPatients = loadOptionalFromStorage<Patient[]>("patients")
  const cachedPatientReports = loadOptionalFromStorage<PatientReport[]>("patientReports")
  const cachedSessions = loadOptionalFromStorage<Session[]>("sessions")
  const cachedDentalConsultations = loadOptionalFromStorage<DentalConsultation[]>("dentalConsultations")
  const cachedAppointments = loadOptionalFromStorage<Appointment[]>("appointments")
  const cachedPayments = loadOptionalFromStorage<Payment[]>("payments")
  const cachedExpenses = loadOptionalFromStorage<Expense[]>("expenses")
  const cachedBillingPlans = loadOptionalFromStorage<BillingPlan[]>("billingPlans")
  const cachedWaitingList = loadOptionalFromStorage<WaitingListEntry[]>("waitingList")
  const cachedExercises = loadOptionalFromStorage<Exercise[]>("exercises")
  const cachedExerciseCategories = loadOptionalFromStorage<ExerciseCategory[]>("exerciseCategories")
  const cachedExerciseSubcategories = loadOptionalFromStorage<ExerciseSubcategory[]>("exerciseSubcategories")
  const cachedRoutines = loadOptionalFromStorage<Routine[]>("routines")
  const cachedSessionTypes = loadOptionalFromStorage<SessionType[]>("sessionTypes")
  const cachedTemplates = loadOptionalFromStorage<SessionTemplate[]>("templates")
  const cachedSnapshotAvailable = supabaseEnabled && hasStoredSnapshot()
  const [clinic, setClinic] = useState<Clinic>(() =>
    normalizeClinic(cachedClinic ?? (supabaseEnabled ? mockClinic : loadFromStorage("clinic", mockClinic))),
  )
  const [branches, setBranches] = useState<Branch[]>(() => cachedBranches ?? (supabaseEnabled ? [] : loadFromStorage("branches", mockBranches)))
  const [professionals, setProfessionals] = useState<Professional[]>(() => cachedProfessionals ?? (supabaseEnabled ? [] : loadFromStorage("professionals", mockProfessionals)))
  const [supplies, setSupplies] = useState<Supply[]>(() => cachedSupplies ?? (supabaseEnabled ? [] : loadFromStorage("supplies", mockSupplies)))
  const [supplyMovements, setSupplyMovements] = useState<SupplyMovement[]>(() => cachedSupplyMovements ?? (supabaseEnabled ? [] : loadFromStorage("supplyMovements", mockSupplyMovements)))
  const [patients, setPatients] = useState<Patient[]>(() => cachedPatients ?? (supabaseEnabled ? [] : loadFromStorage("patients", mockPatients)))
  const [patientReports, setPatientReports] = useState<PatientReport[]>(() => cachedPatientReports ?? (supabaseEnabled ? [] : loadFromStorage("patientReports", mockPatientReports)))
  const [sessions, setSessions] = useState<Session[]>(() => cachedSessions ?? (supabaseEnabled ? [] : loadFromStorage("sessions", mockSessions)))
  const [dentalConsultations, setDentalConsultations] = useState<DentalConsultation[]>(() =>
    cachedDentalConsultations ?? (supabaseEnabled ? [] : loadFromStorage("dentalConsultations", [])),
  )
  const [appointments, setAppointments] = useState<Appointment[]>(() => cachedAppointments ?? (supabaseEnabled ? [] : loadFromStorage("appointments", mockAppointments)))
  const [payments, setPayments] = useState<Payment[]>(() => cachedPayments ?? (supabaseEnabled ? [] : loadFromStorage("payments", mockPayments)))
  const [expenses, setExpenses] = useState<Expense[]>(() => cachedExpenses ?? (supabaseEnabled ? [] : loadFromStorage("expenses", mockExpenses)))
  const [billingPlans, setBillingPlans] = useState<BillingPlan[]>(() => cachedBillingPlans ?? (supabaseEnabled ? [] : loadFromStorage("billingPlans", mockBillingPlans)))
  const [waitingList, setWaitingList] = useState<WaitingListEntry[]>(() => cachedWaitingList ?? (supabaseEnabled ? [] : loadFromStorage("waitingList", mockWaitingList)))
  const [exercises, setExercises] = useState<Exercise[]>(() => cachedExercises ?? (supabaseEnabled ? [] : loadFromStorage("exercises", mockExercises)))
  const [exerciseCategories, setExerciseCategories] = useState<ExerciseCategory[]>(() => cachedExerciseCategories ?? (supabaseEnabled ? [] : loadFromStorage("exerciseCategories", defaultExerciseCategories)))
  const [exerciseSubcategories, setExerciseSubcategories] = useState<ExerciseSubcategory[]>(() => cachedExerciseSubcategories ?? (supabaseEnabled ? [] : loadFromStorage("exerciseSubcategories", defaultExerciseSubcategories)))
  const [routines, setRoutines] = useState<Routine[]>(() => cachedRoutines ?? (supabaseEnabled ? [] : loadFromStorage("routines", mockRoutines)))
  const [templates, setTemplates] = useState<SessionTemplate[]>(() => cachedTemplates ?? (supabaseEnabled ? [] : defaultTemplates))
  const [sessionTypes, setSessionTypes] = useState<SessionType[]>(() => cachedSessionTypes ?? (supabaseEnabled ? [] : loadFromStorage("sessionTypes", defaultSessionTypes)))
  const [authReady, setAuthReady] = useState(() => !supabaseEnabled)
  const [dataReady, setDataReady] = useState(() => !supabaseEnabled || cachedSnapshotAvailable)
  const [isAuthenticated, setIsAuthenticated] = useState(false)
  const [currentUser, setCurrentUser] = useState(() =>
    loadFromStorage("currentUser", { name: "Dra. Laura Mendez", email: "laura@fisiointegral.com", role: "Fisioterapeuta" }),
  )

  useEffect(() => {
    if (clinic.clinicType !== "dental") return

    const defaultPlansByName = new Map(
      DEFAULT_DENTAL_BILLING_PLANS.map((plan) => [plan.name.trim().toLowerCase(), plan]),
    )
    const existingNames = new Set(billingPlans.map((plan) => plan.name.trim().toLowerCase()))
    const missingDefaults = DEFAULT_DENTAL_BILLING_PLANS.filter(
      (plan) => !existingNames.has(plan.name.trim().toLowerCase()),
    )
    const plansNeedingPriceSync = billingPlans.filter((plan) => {
      const defaultPlan = defaultPlansByName.get(plan.name.trim().toLowerCase())
      return defaultPlan ? plan.price <= 0 : false
    })

    if (missingDefaults.length === 0 && plansNeedingPriceSync.length === 0) return

    const now = new Date().toISOString().split("T")[0]
    const localPlans = missingDefaults.map((plan) => ({
      ...plan,
      id: generateId("plan"),
      clinicId: clinic.id,
      createdAt: now,
      updatedAt: now,
    }))

    setBillingPlans((prev) => {
      const prevNames = new Set(prev.map((plan) => plan.name.trim().toLowerCase()))
      const safeToAppend = localPlans.filter((plan) => !prevNames.has(plan.name.trim().toLowerCase()))
      const normalized = prev.map((plan) => {
        const defaultPlan = defaultPlansByName.get(plan.name.trim().toLowerCase())
        if (!defaultPlan || plan.price > 0) return plan
        return { ...plan, price: defaultPlan.price, updatedAt: now }
      })
      return safeToAppend.length > 0 ? [...normalized, ...safeToAppend] : normalized
    })

    if (supabaseEnabled) {
      for (const plan of plansNeedingPriceSync) {
        if (!isUuid(plan.id)) continue
        const defaultPlan = defaultPlansByName.get(plan.name.trim().toLowerCase())
        if (!defaultPlan) continue
        void updateBillingPlanInSupabase(plan.id, { price: defaultPlan.price }).catch((error) => {
          console.error("No se pudo actualizar precio de plan dental por defecto en Supabase", error)
        })
      }

      for (const plan of localPlans) {
        const { id, clinicId, createdAt, updatedAt, ...payload } = plan
        void createBillingPlanInSupabase(clinic.id, payload)
          .then((remotePlan) => {
            setBillingPlans((prev) => prev.map((item) => (item.id === id ? remotePlan : item)))
          })
          .catch((error) => {
            console.error("No se pudo crear plan dental por defecto en Supabase", error)
          })
      }
    }
  }, [billingPlans, clinic.clinicType, clinic.id, supabaseEnabled])

  // Persist to localStorage
  useEffect(() => { saveToStorage("clinic", clinic) }, [clinic])
  useEffect(() => { saveToStorage("branches", branches) }, [branches])
  useEffect(() => { saveToStorage("professionals", professionals) }, [professionals])
  useEffect(() => { saveToStorage("supplies", supplies) }, [supplies])
  useEffect(() => { saveToStorage("supplyMovements", supplyMovements) }, [supplyMovements])
  useEffect(() => { saveToStorage("patients", patients) }, [patients])
  useEffect(() => { saveToStorage("patientReports", patientReports) }, [patientReports])
  useEffect(() => { saveToStorage("sessions", sessions) }, [sessions])
  useEffect(() => { saveToStorage("dentalConsultations", dentalConsultations) }, [dentalConsultations])
  useEffect(() => { saveToStorage("appointments", appointments) }, [appointments])
  useEffect(() => { saveToStorage("payments", payments) }, [payments])
  useEffect(() => { saveToStorage("expenses", expenses) }, [expenses])
  useEffect(() => { saveToStorage("billingPlans", billingPlans) }, [billingPlans])
  useEffect(() => { saveToStorage("waitingList", waitingList) }, [waitingList])
  useEffect(() => { saveToStorage("exercises", exercises) }, [exercises])
  useEffect(() => { saveToStorage("exerciseCategories", exerciseCategories) }, [exerciseCategories])
  useEffect(() => { saveToStorage("exerciseSubcategories", exerciseSubcategories) }, [exerciseSubcategories])
  useEffect(() => { saveToStorage("routines", routines) }, [routines])
  useEffect(() => { saveToStorage("sessionTypes", sessionTypes) }, [sessionTypes])
  useEffect(() => {
    if (!supabaseEnabled) {
      saveToStorage("templates", templates)
    }
  }, [supabaseEnabled, templates])
  useEffect(() => {
    if (!supabaseEnabled) {
      saveToStorage("isAuthenticated", isAuthenticated)
    }
  }, [isAuthenticated, supabaseEnabled])
  useEffect(() => {
    saveToStorage("currentUser", currentUser)
  }, [currentUser])

  useEffect(() => {
    if (!supabaseEnabled) return
    const supabase = getSupabaseClient()

    const applySession = (session: { user?: { email?: string | null; user_metadata?: Record<string, unknown> } } | null) => {
      if (!session?.user) {
        setIsAuthenticated(false)
        setDataReady(true)
        setCurrentUser({ name: "Invitado", email: "", role: "Fisioterapeuta" })
        return
      }

      const email = session.user.email ?? ""
      const fullName = typeof session.user.user_metadata?.full_name === "string"
        ? session.user.user_metadata.full_name
        : email.split("@")[0] || "Usuario"
      const role = typeof session.user.user_metadata?.role === "string"
        ? session.user.user_metadata.role
        : "Fisioterapeuta"

      const canReuseCachedSnapshot = cachedSnapshotAvailable && currentUser.email === email
      setIsAuthenticated(true)
      setDataReady(canReuseCachedSnapshot)
      setCurrentUser({ name: fullName, email, role })

      void isUserActive((session as any).user.id)
        .then(async (active) => {
          if (active) return
          try {
            await supabase.auth.signOut()
          } catch (error) {
            console.error("No se pudo cerrar sesion de usuario suspendido", error)
          }
          setIsAuthenticated(false)
          setCurrentUser({ name: "Invitado", email: "", role: "Fisioterapeuta" })
        })
        .catch((error) => {
          console.error("No se pudo validar estado del usuario", error)
        })
    }

    let cancelled = false
    void supabase.auth.getSession().then(({ data }) => {
      if (cancelled) return
      applySession(data.session as any)
      setAuthReady(true)
    })

    const { data: subscription } = supabase.auth.onAuthStateChange((_event, session) => {
      applySession(session as any)
      setAuthReady(true)
    })

    return () => {
      cancelled = true
      subscription.subscription.unsubscribe()
    }
  }, [supabaseEnabled])

  useEffect(() => {
    if (!supabaseEnabled || !isAuthenticated) return

    let cancelled = false

    const syncFromSupabase = async () => {
      try {
        const clinicContext = await getCurrentClinicContext()
        if (cancelled) return
        setClinic((prev) => ({
          ...prev,
          id: clinicContext.clinicId,
          name: clinicContext.clinicName,
          logo: clinicContext.clinicLogo,
          subscriptionPlan: clinicContext.clinicSubscriptionPlan,
          clinicType: clinicContext.clinicType,
        }))

        const [
          remoteBranches,
          remoteProfessionals,
          remoteSupplies,
          remoteSupplyMovements,
          remotePatients,
          remotePatientReports,
          remoteSessions,
          remoteDentalConsultations,
          remoteAppointments,
          remotePayments,
          remoteExpenses,
          remoteBillingPlans,
          remoteWaitingList,
          remoteExercises,
          remoteTaxonomy,
          remoteRoutines,
          remoteTemplates,
          remoteSessionTypes,
          profile,
        ] = await Promise.all([
          fetchBranchesFromSupabase(clinicContext.clinicId),
          fetchProfessionalsFromSupabase(clinicContext.clinicId),
          fetchSuppliesFromSupabase(clinicContext.clinicId),
          fetchSupplyMovementsFromSupabase(clinicContext.clinicId),
          fetchPatientsFromSupabase(clinicContext.clinicId),
          fetchPatientReportsFromSupabase(clinicContext.clinicId),
          fetchSessionsFromSupabase(clinicContext.clinicId),
          fetchDentalConsultationsFromSupabase(clinicContext.clinicId),
          fetchAppointmentsFromSupabase(clinicContext.clinicId),
          fetchPaymentsFromSupabase(clinicContext.clinicId),
          fetchExpensesFromSupabase(clinicContext.clinicId),
          fetchBillingPlansFromSupabase(clinicContext.clinicId),
          fetchWaitingListFromSupabase(clinicContext.clinicId),
          fetchExercisesFromSupabase(clinicContext.clinicId),
          ensureDefaultExerciseTaxonomyInSupabase(clinicContext.clinicId, defaultExerciseCategories, defaultExerciseSubcategories),
          fetchRoutinesFromSupabase(clinicContext.clinicId),
          ensureDefaultSessionTemplatesInSupabase(clinicContext.clinicId, defaultTemplates),
          ensureDefaultSessionTypesInSupabase(clinicContext.clinicId, defaultSessionTypes),
          fetchCurrentUserProfileFromSupabase().catch(() => null),
        ])
        if (cancelled) return
        setBranches(remoteBranches)
        setProfessionals(remoteProfessionals)
        setSupplies(remoteSupplies)
        setSupplyMovements(remoteSupplyMovements)
        setPatients(remotePatients)
        setPatientReports(remotePatientReports)
        setSessions(remoteSessions)
        setDentalConsultations(remoteDentalConsultations)
        setAppointments(remoteAppointments)
        setPayments(remotePayments)
        setExpenses(remoteExpenses)
        setBillingPlans(remoteBillingPlans)
        setWaitingList(remoteWaitingList)
        setExercises(remoteExercises)
        setExerciseCategories(remoteTaxonomy.categories)
        setExerciseSubcategories(remoteTaxonomy.subcategories)
        setRoutines(remoteRoutines)
        setTemplates(remoteTemplates)
        setSessionTypes(remoteSessionTypes)
        setDataReady(true)
        if (profile) {
          setCurrentUser((prev) => ({
            ...prev,
            name: profile.fullName || prev.name,
            role: profile.jobTitle || prev.role,
          }))
        }
      } catch (error) {
        console.error("No se pudo sincronizar desde Supabase", error)
        if (!cancelled) {
          setDataReady(true)
        }
      }
    }

    void syncFromSupabase()
    return () => {
      cancelled = true
    }
  }, [isAuthenticated, supabaseEnabled])

  const login = useCallback(async (email: string, password: string) => {
    if (!supabaseEnabled) {
      return { ok: false, error: "Supabase no esta configurado. Revisa NEXT_PUBLIC_SUPABASE_URL y NEXT_PUBLIC_SUPABASE_ANON_KEY." }
    }

    try {
      const supabase = getSupabaseClient()
      const { data, error } = await supabase.auth.signInWithPassword({ email, password })
      if (error || !data.session) {
        return { ok: false, error: error?.message ?? "Credenciales invalidas" }
      }
      const active = await isUserActive(data.user.id)
      if (!active) {
        await supabase.auth.signOut()
        return { ok: false, error: "Tu cuenta esta suspendida. Contacta al administrador." }
      }
      return { ok: true }
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : "No se pudo iniciar sesion" }
    }
  }, [supabaseEnabled])

  const logout = useCallback(async () => {
    if (supabaseEnabled) {
      try {
        const supabase = getSupabaseClient()
        await supabase.auth.signOut()
      } catch (error) {
        console.error("No se pudo cerrar sesion en Supabase", error)
      }
    }
    setIsAuthenticated(false)
  }, [supabaseEnabled])

  // Patients
  const addPatient = useCallback((data: Omit<Patient, "id" | "clinicId" | "createdAt" | "updatedAt">) => {
    const now = new Date().toISOString().split("T")[0]
    const patient: Patient = {
      ...data,
      attachments: data.attachments ?? [],
      id: generateId("pat"),
      clinicId: clinic.id,
      createdAt: now,
      updatedAt: now,
    }
    setPatients(prev => [...prev, patient])

    if (supabaseEnabled) {
      void createPatientInSupabase(clinic.id, data)
        .then((remotePatient) => {
          setPatients((prev) =>
            prev.map((item) => (item.id === patient.id ? remotePatient : item)),
          )
        })
        .catch((error) => {
          console.error("No se pudo crear paciente en Supabase", error)
        })
    }

    return patient
  }, [clinic.id, supabaseEnabled])

  const updatePatient = useCallback((id: string, data: Partial<Patient>) => {
    setPatients(prev => prev.map(p => p.id === id ? { ...p, ...data, updatedAt: new Date().toISOString().split("T")[0] } : p))

    if (supabaseEnabled && isUuid(id)) {
      void updatePatientInSupabase(id, { ...data, clinicId: clinic.id }).catch((error) => {
        console.error("No se pudo actualizar paciente en Supabase", error)
      })
    }
  }, [clinic.id, supabaseEnabled])

  const deletePatient = useCallback((id: string) => {
    setPatients(prev => prev.filter(p => p.id !== id))

    if (supabaseEnabled && isUuid(id)) {
      void deletePatientInSupabase(id).catch((error) => {
        console.error("No se pudo eliminar paciente en Supabase", error)
      })
    }
  }, [supabaseEnabled])

  const getPatient = useCallback((id: string) => {
    return patients.find(p => p.id === id)
  }, [patients])

  const searchPatients = useCallback((query: string) => {
    if (!query) return patients
    const q = query.toLowerCase()
    return patients.filter(p =>
      p.cedula.toLowerCase().includes(q) ||
      p.firstName.toLowerCase().includes(q) ||
      p.lastName.toLowerCase().includes(q) ||
      `${p.firstName} ${p.lastName}`.toLowerCase().includes(q)
    )
  }, [patients])

  const addPatientReport = useCallback(async (data: Omit<PatientReport, "id" | "clinicId" | "createdAt">) => {
    const createdAt = new Date().toISOString().split("T")[0]
    const report: PatientReport = {
      ...data,
      id: generateId("rep"),
      clinicId: clinic.id,
      createdAt,
    }

    if (supabaseEnabled) {
      const remoteReport = await createPatientReportInSupabase(clinic.id, data)
      setPatientReports((prev) => [remoteReport, ...prev])
      return remoteReport
    }

    setPatientReports((prev) => [report, ...prev])
    return report
  }, [clinic.id, supabaseEnabled])

  const getPatientReports = useCallback((patientId: string) => {
    return patientReports
      .filter((report) => report.patientId === patientId)
      .sort((a, b) => b.date.localeCompare(a.date))
  }, [patientReports])

  const addBranch = useCallback((data: Omit<Branch, "id" | "clinicId">) => {
    const branchLimit = getBranchLimitForPlan(clinic.subscriptionPlan)
    if (branchLimit !== null && branches.length >= branchLimit) {
      throw new Error(`El plan basico permite hasta ${branchLimit} sucursales. Actualiza a Premium para agregar mas.`)
    }

    const normalizedData: Omit<Branch, "id" | "clinicId"> = {
      ...data,
      onlineBookingSlug: data.onlineBookingSlug ? normalizeOnlineBookingSlug(data.onlineBookingSlug) : undefined,
      googleCalendarConnected: data.googleCalendarConnected ?? false,
      onlineBookingEnabled: data.onlineBookingEnabled ?? false,
      onlineBookingDepositAmount: data.onlineBookingDepositAmount ?? 500,
      onlineBookingSlotIntervalMinutes: data.onlineBookingSlotIntervalMinutes ?? 30,
      onlineBookingCapacity: data.onlineBookingCapacity ?? 1,
    }

    const branch: Branch = {
      ...normalizedData,
      id: generateId("branch"),
      clinicId: clinic.id,
    }

    setBranches((prev) => [...prev, branch].sort((a, b) => Number(b.isPrimary) - Number(a.isPrimary) || a.name.localeCompare(b.name)))

    if (supabaseEnabled) {
      void createBranchInSupabase(clinic.id, normalizedData)
        .then((remoteBranch) => {
          setBranches((prev) =>
            prev
              .map((item) => (item.id === branch.id ? remoteBranch : item))
              .sort((a, b) => Number(b.isPrimary) - Number(a.isPrimary) || a.name.localeCompare(b.name)),
          )
        })
        .catch((error) => {
          console.error("No se pudo crear sucursal en Supabase", error)
        })
    }

    return branch
  }, [branches.length, clinic.id, clinic.subscriptionPlan, supabaseEnabled])

  const updateBranch = useCallback((id: string, data: Partial<Branch>) => {
    const normalizedData: Partial<Branch> = {
      ...data,
      ...(data.onlineBookingSlug !== undefined
        ? { onlineBookingSlug: data.onlineBookingSlug ? normalizeOnlineBookingSlug(data.onlineBookingSlug) : undefined }
        : {}),
    }

    setBranches((prev) =>
      prev
        .map((branch) => (branch.id === id ? { ...branch, ...normalizedData } : branch))
        .sort((a, b) => Number(b.isPrimary) - Number(a.isPrimary) || a.name.localeCompare(b.name)),
    )

    if (supabaseEnabled && isUuid(id)) {
      void updateBranchInSupabase(id, normalizedData).catch((error) => {
        console.error("No se pudo actualizar sucursal en Supabase", error)
      })
    }
  }, [supabaseEnabled])

  const addProfessional = useCallback((data: Omit<Professional, "id" | "clinicId" | "createdAt" | "updatedAt">) => {
    const now = new Date().toISOString().split("T")[0]
    const professional: Professional = {
      ...data,
      id: generateId("prof"),
      clinicId: clinic.id,
      firstName: data.firstName.trim(),
      lastName: data.lastName.trim(),
      role: data.role.trim(),
      specialty: data.specialty?.trim() || undefined,
      phone: data.phone?.trim() || undefined,
      email: data.email?.trim() || undefined,
      notes: data.notes?.trim() || undefined,
      isActive: data.isActive,
      createdAt: now,
      updatedAt: now,
    }

    setProfessionals((prev) =>
      [...prev, professional].sort((a, b) => `${a.lastName} ${a.firstName}`.localeCompare(`${b.lastName} ${b.firstName}`)),
    )

    if (supabaseEnabled) {
      void createProfessionalInSupabase(clinic.id, data)
        .then((remoteProfessional) => {
          setProfessionals((prev) =>
            prev
              .map((item) => (item.id === professional.id ? remoteProfessional : item))
              .sort((a, b) => `${a.lastName} ${a.firstName}`.localeCompare(`${b.lastName} ${b.firstName}`)),
          )
        })
        .catch((error) => {
          console.error("No se pudo crear profesional en Supabase", error)
        })
    }

    return professional
  }, [clinic.id, supabaseEnabled])

  const updateProfessional = useCallback((id: string, data: Partial<Professional>) => {
    const now = new Date().toISOString().split("T")[0]

    setProfessionals((prev) =>
      prev
        .map((professional) =>
          professional.id === id
            ? {
                ...professional,
                ...data,
                firstName: data.firstName !== undefined ? data.firstName.trim() : professional.firstName,
                lastName: data.lastName !== undefined ? data.lastName.trim() : professional.lastName,
                role: data.role !== undefined ? data.role.trim() : professional.role,
                specialty: data.specialty !== undefined ? (data.specialty?.trim() || undefined) : professional.specialty,
                phone: data.phone !== undefined ? (data.phone?.trim() || undefined) : professional.phone,
                email: data.email !== undefined ? (data.email?.trim() || undefined) : professional.email,
                notes: data.notes !== undefined ? (data.notes?.trim() || undefined) : professional.notes,
                updatedAt: now,
              }
            : professional,
        )
        .sort((a, b) => `${a.lastName} ${a.firstName}`.localeCompare(`${b.lastName} ${b.firstName}`)),
    )

    if (supabaseEnabled && isUuid(id)) {
      void updateProfessionalInSupabase(id, data).catch((error) => {
        console.error("No se pudo actualizar profesional en Supabase", error)
      })
    }
  }, [supabaseEnabled])

  const deleteProfessional = useCallback((id: string) => {
    setProfessionals((prev) => prev.filter((professional) => professional.id !== id))

    if (supabaseEnabled && isUuid(id)) {
      void deleteProfessionalInSupabase(id).catch((error) => {
        console.error("No se pudo eliminar profesional en Supabase", error)
      })
    }
  }, [cachedSnapshotAvailable, currentUser.email, supabaseEnabled])

  const addSupply = useCallback((data: Omit<Supply, "id" | "clinicId" | "createdAt" | "updatedAt">) => {
    const now = new Date().toISOString().split("T")[0]
    const supply: Supply = {
      ...data,
      id: generateId("sup"),
      clinicId: clinic.id,
      name: data.name.trim(),
      supplier: data.supplier?.trim() || undefined,
      description: data.description?.trim() || undefined,
      createdAt: now,
      updatedAt: now,
    }

    setSupplies((prev) => [...prev, supply].sort((a, b) => a.name.localeCompare(b.name)))

    if (supabaseEnabled) {
      void createSupplyInSupabase(clinic.id, data)
        .then((remoteSupply) => {
          setSupplies((prev) =>
            prev.map((item) => (item.id === supply.id ? remoteSupply : item)).sort((a, b) => a.name.localeCompare(b.name)),
          )
        })
        .catch((error) => {
          console.error("No se pudo crear insumo en Supabase", error)
        })
    }

    return supply
  }, [clinic.id, supabaseEnabled])

  const updateSupply = useCallback((id: string, data: Partial<Supply>) => {
    const now = new Date().toISOString().split("T")[0]

    setSupplies((prev) =>
      prev
        .map((supply) =>
          supply.id === id
            ? {
                ...supply,
                ...data,
                name: data.name !== undefined ? data.name.trim() : supply.name,
                supplier: data.supplier !== undefined ? (data.supplier?.trim() || undefined) : supply.supplier,
                description: data.description !== undefined ? (data.description?.trim() || undefined) : supply.description,
                updatedAt: now,
              }
            : supply,
        )
        .sort((a, b) => a.name.localeCompare(b.name)),
    )

    if (supabaseEnabled && isUuid(id)) {
      void updateSupplyInSupabase(id, data).catch((error) => {
        console.error("No se pudo actualizar insumo en Supabase", error)
      })
    }
  }, [supabaseEnabled])

  const deleteSupply = useCallback((id: string) => {
    setSupplies((prev) => prev.filter((supply) => supply.id !== id))
    setSupplyMovements((prev) => prev.filter((movement) => movement.supplyId !== id))

    if (supabaseEnabled && isUuid(id)) {
      void deleteSupplyInSupabase(id).catch((error) => {
        console.error("No se pudo eliminar insumo en Supabase", error)
      })
    }
  }, [supabaseEnabled])

  const addSupplyMovement = useCallback(async (data: Omit<SupplyMovement, "id" | "clinicId" | "createdAt">) => {
    const createdAt = new Date().toISOString().split("T")[0]
    const movement: SupplyMovement = {
      ...data,
      id: generateId("supmov"),
      clinicId: clinic.id,
      notes: data.notes?.trim() || undefined,
      createdAt,
    }

    setSupplyMovements((prev) =>
      [movement, ...prev].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt)),
    )
    setSupplies((prev) =>
      prev
        .map((supply) =>
          supply.id === data.supplyId
            ? { ...supply, currentStock: data.newStock, updatedAt: createdAt }
            : supply,
        )
        .sort((a, b) => a.name.localeCompare(b.name)),
    )

    if (supabaseEnabled) {
      try {
        const remoteMovement = await createSupplyMovementInSupabase(clinic.id, data)
        if (isUuid(data.supplyId)) {
          await updateSupplyInSupabase(data.supplyId, { currentStock: data.newStock })
        }
        setSupplyMovements((prev) =>
          prev
            .map((item) => (item.id === movement.id ? remoteMovement : item))
            .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt)),
        )
        return remoteMovement
      } catch (error) {
        console.error("No se pudo crear movimiento de insumo en Supabase", error)
      }
    }

    return movement
  }, [clinic.id, supabaseEnabled])

  // Sessions
  const addSession = useCallback(async (data: Omit<Session, "id" | "clinicId" | "createdAt">) => {
    const session: Session = { ...data, id: generateId("ses"), clinicId: clinic.id, createdAt: new Date().toISOString().split("T")[0] }
    setSessions(prev => [...prev, session])

    if (supabaseEnabled) {
      try {
        const remoteSession = await createSessionInSupabase(clinic.id, data)
        setSessions((prev) => prev.map((item) => (item.id === session.id ? remoteSession : item)))
        return remoteSession
      } catch (error) {
        console.error("No se pudo crear sesion en Supabase", error)
      }
    }

    return session
  }, [clinic.id, supabaseEnabled])

  const updateSession = useCallback((id: string, data: Partial<Session>) => {
    setSessions(prev => prev.map(s => s.id === id ? { ...s, ...data } : s))

    if (supabaseEnabled && isUuid(id)) {
      void updateSessionInSupabase(id, { ...data, clinicId: clinic.id }).catch((error) => {
        console.error("No se pudo actualizar sesion en Supabase", error)
      })
    }
  }, [clinic.id, supabaseEnabled])

  const deleteSession = useCallback((id: string) => {
    setSessions(prev => prev.filter(s => s.id !== id))

    if (supabaseEnabled && isUuid(id)) {
      void deleteSessionInSupabase(id).catch((error) => {
        console.error("No se pudo eliminar sesion en Supabase", error)
      })
    }
  }, [supabaseEnabled])

  const getPatientSessions = useCallback((patientId: string) => {
    return sessions.filter(s => s.patientId === patientId).sort((a, b) => b.date.localeCompare(a.date))
  }, [sessions])

  const addSessionType = useCallback((data: Omit<SessionType, "id" | "clinicId">) => {
    const sessionType: SessionType = {
      ...data,
      id: generateId("stype"),
      clinicId: clinic.id,
    }
    setSessionTypes((prev) =>
      [...prev, sessionType].sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name)),
    )

    if (supabaseEnabled) {
      void createSessionTypeInSupabase(clinic.id, data)
        .then((remoteSessionType) => {
          setSessionTypes((prev) =>
            prev
              .map((item) => (item.id === sessionType.id ? remoteSessionType : item))
              .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name)),
          )
        })
        .catch((error) => {
          console.error("No se pudo crear tipo de sesion en Supabase", error)
        })
    }

    return sessionType
  }, [clinic.id, supabaseEnabled])

  const updateSessionType = useCallback((id: string, data: Partial<SessionType>) => {
    setSessionTypes((prev) =>
      prev
        .map((item) => (item.id === id ? { ...item, ...data } : item))
        .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name)),
    )

    if (supabaseEnabled && isUuid(id)) {
      void updateSessionTypeInSupabase(id, data).catch((error) => {
        console.error("No se pudo actualizar tipo de sesion en Supabase", error)
      })
    }
  }, [supabaseEnabled])

  const deleteSessionType = useCallback((id: string) => {
    setSessionTypes((prev) => prev.filter((item) => item.id !== id))

    if (supabaseEnabled && isUuid(id)) {
      void deleteSessionTypeInSupabase(id).catch((error) => {
        console.error("No se pudo eliminar tipo de sesion en Supabase", error)
      })
    }
  }, [supabaseEnabled])

  const addDentalConsultation = useCallback(async (data: Omit<DentalConsultation, "id" | "clinicId" | "createdAt">) => {
    if (supabaseEnabled) {
      const remoteConsultation = await createDentalConsultationInSupabase(clinic.id, data)
      setDentalConsultations((prev) => [remoteConsultation, ...prev])
      return remoteConsultation
    }

    const consultation: DentalConsultation = {
      ...data,
      id: generateId("dcon"),
      clinicId: clinic.id,
      createdAt: new Date().toISOString().split("T")[0],
    }
    setDentalConsultations((prev) => [consultation, ...prev])
    return consultation
  }, [clinic.id, supabaseEnabled])

  const updateDentalConsultation = useCallback((id: string, data: Partial<DentalConsultation>) => {
    setDentalConsultations((prev) =>
      prev
        .map((consultation) => (consultation.id === id ? { ...consultation, ...data } : consultation))
        .sort((a, b) => b.date.localeCompare(a.date)),
    )

    if (supabaseEnabled && isUuid(id)) {
      void updateDentalConsultationInSupabase(id, data).catch((error) => {
        console.error("No se pudo actualizar consulta odontológica en Supabase", error)
      })
    }
  }, [supabaseEnabled])

  const deleteDentalConsultation = useCallback((id: string) => {
    setDentalConsultations((prev) => prev.filter((consultation) => consultation.id !== id))

    if (supabaseEnabled && isUuid(id)) {
      void deleteDentalConsultationInSupabase(id).catch((error) => {
        console.error("No se pudo eliminar consulta odontológica en Supabase", error)
      })
    }
  }, [supabaseEnabled])

  const getPatientDentalConsultations = useCallback((patientId: string) => {
    return dentalConsultations
      .filter((consultation) => consultation.patientId === patientId)
      .sort((a, b) => b.date.localeCompare(a.date))
  }, [dentalConsultations])

  // Appointments
  const addAppointment = useCallback(async (data: Omit<Appointment, "id" | "clinicId">) => {
    if (supabaseEnabled) {
      const remoteAppointment = await createAppointmentInSupabase(clinic.id, data)
      setAppointments((prev) => [...prev, remoteAppointment])
      return remoteAppointment
    }

    const appointment: Appointment = { ...data, id: generateId("apt"), clinicId: clinic.id }
    setAppointments(prev => [...prev, appointment])
    return appointment
  }, [clinic.id, supabaseEnabled])

  const updateAppointment = useCallback((id: string, data: Partial<Appointment>) => {
    setAppointments(prev => prev.map(a => a.id === id ? { ...a, ...data } : a))

    if (supabaseEnabled && isUuid(id)) {
      void updateAppointmentInSupabase(id, data).catch((error) => {
        console.error("No se pudo actualizar cita en Supabase", error)
      })
    }
  }, [supabaseEnabled])

  const deleteAppointment = useCallback((id: string) => {
    setAppointments(prev => prev.filter(a => a.id !== id))

    if (supabaseEnabled && isUuid(id)) {
      void deleteAppointmentInSupabase(id).catch((error) => {
        console.error("No se pudo eliminar cita en Supabase", error)
      })
    }
  }, [supabaseEnabled])

  const getAppointmentsByDate = useCallback((date: string) => {
    return appointments.filter(a => a.date === date).sort((a, b) => a.startTime.localeCompare(b.startTime))
  }, [appointments])

  // Payments
  const addPayment = useCallback((data: Omit<Payment, "id" | "clinicId">) => {
    const payment: Payment = { ...data, id: generateId("pay"), clinicId: clinic.id }
    setPayments(prev => [...prev, payment])

    if (supabaseEnabled) {
      void createPaymentInSupabase(clinic.id, data)
        .then((remotePayment) => {
          setPayments((prev) =>
            prev.map((item) =>
              item.id === payment.id
                ? {
                    ...remotePayment,
                    linkedSessionIds: item.linkedSessionIds ?? remotePayment.linkedSessionIds ?? [],
                  }
                : item,
            ),
          )
        })
        .catch((error) => {
          console.error("No se pudo crear pago en Supabase", error)
        })
    }

    return payment
  }, [clinic.id, supabaseEnabled])

  const updatePayment = useCallback((id: string, data: Partial<Payment>) => {
    setPayments(prev => prev.map(p => p.id === id ? { ...p, ...data } : p))

    if (supabaseEnabled && isUuid(id)) {
      void updatePaymentInSupabase(id, data).catch((error) => {
        console.error("No se pudo actualizar pago en Supabase", error)
      })
    }
  }, [supabaseEnabled])

  const deletePayment = useCallback((id: string) => {
    setPayments(prev => prev.filter(p => p.id !== id))

    if (supabaseEnabled && isUuid(id)) {
      void deletePaymentInSupabase(id).catch((error) => {
        console.error("No se pudo eliminar pago en Supabase", error)
      })
    }
  }, [supabaseEnabled])

  const assignSessionToPackage = useCallback((sessionId: string, paymentId?: string) => {
    const nextPayments = reassignSessionPackage(payments, sessionId, paymentId)
    setPayments(nextPayments)

    if (supabaseEnabled) {
      const changedPayments = nextPayments.filter((nextPayment) => {
        const previousPayment = payments.find((payment) => payment.id === nextPayment.id)
        const previousLinked = previousPayment?.linkedSessionIds ?? []
        const nextLinked = nextPayment.linkedSessionIds ?? []
        return JSON.stringify(previousLinked) !== JSON.stringify(nextLinked)
      })

      changedPayments.forEach((payment) => {
        if (!isUuid(payment.id)) return
        void updatePaymentInSupabase(payment.id, {
          linkedSessionIds: payment.linkedSessionIds ?? [],
          paymentKind: payment.paymentKind,
        }).catch((error) => {
          console.error("No se pudo actualizar cuponera en Supabase", error)
        })
      })
    }
  }, [payments, supabaseEnabled])

  const getPatientPayments = useCallback((patientId: string) => {
    return payments.filter(p => p.patientId === patientId).sort((a, b) => b.date.localeCompare(a.date))
  }, [payments])

  // Expenses
  const addExpense = useCallback((data: Omit<Expense, "id" | "clinicId">) => {
    const expense: Expense = { ...data, id: generateId("exp"), clinicId: clinic.id }
    setExpenses(prev => [...prev, expense])

    if (supabaseEnabled) {
      void createExpenseInSupabase(clinic.id, data)
        .then((remoteExpense) => {
          setExpenses((prev) => prev.map((item) => (item.id === expense.id ? remoteExpense : item)))
        })
        .catch((error) => {
          console.error("No se pudo crear gasto en Supabase", error)
        })
    }

    return expense
  }, [clinic.id, supabaseEnabled])

  const updateExpense = useCallback((id: string, data: Partial<Expense>) => {
    setExpenses(prev => prev.map(e => e.id === id ? { ...e, ...data } : e))

    if (supabaseEnabled && isUuid(id)) {
      void updateExpenseInSupabase(id, data).catch((error) => {
        console.error("No se pudo actualizar gasto en Supabase", error)
      })
    }
  }, [supabaseEnabled])

  const deleteExpense = useCallback((id: string) => {
    setExpenses(prev => prev.filter(e => e.id !== id))

    if (supabaseEnabled && isUuid(id)) {
      void deleteExpenseInSupabase(id).catch((error) => {
        console.error("No se pudo eliminar gasto en Supabase", error)
      })
    }
  }, [supabaseEnabled])

  const addBillingPlan = useCallback((data: Omit<BillingPlan, "id" | "clinicId" | "createdAt" | "updatedAt">) => {
    const now = new Date().toISOString().split("T")[0]
    const plan: BillingPlan = { ...data, id: generateId("plan"), clinicId: clinic.id, createdAt: now, updatedAt: now }
    setBillingPlans((prev) => [plan, ...prev])

    if (supabaseEnabled) {
      void createBillingPlanInSupabase(clinic.id, data)
        .then((remotePlan) => {
          setBillingPlans((prev) => prev.map((item) => (item.id === plan.id ? remotePlan : item)))
        })
        .catch((error) => {
          console.error("No se pudo crear plan en Supabase", error)
        })
    }

    return plan
  }, [clinic.id, supabaseEnabled])

  const updateBillingPlan = useCallback((id: string, data: Partial<BillingPlan>) => {
    const now = new Date().toISOString().split("T")[0]
    setBillingPlans((prev) => prev.map((plan) => (plan.id === id ? { ...plan, ...data, updatedAt: now } : plan)))

    if (supabaseEnabled && isUuid(id)) {
      void updateBillingPlanInSupabase(id, data).catch((error) => {
        console.error("No se pudo actualizar plan en Supabase", error)
      })
    }
  }, [supabaseEnabled])

  const deleteBillingPlan = useCallback((id: string) => {
    setBillingPlans((prev) => prev.filter((plan) => plan.id !== id))

    if (supabaseEnabled && isUuid(id)) {
      void deleteBillingPlanInSupabase(id).catch((error) => {
        console.error("No se pudo eliminar plan en Supabase", error)
      })
    }
  }, [supabaseEnabled])

  // Waiting List
  const addToWaitingList = useCallback((data: Omit<WaitingListEntry, "id" | "clinicId" | "addedAt">) => {
    const entry: WaitingListEntry = { ...data, id: generateId("wl"), clinicId: clinic.id, addedAt: new Date().toISOString().split("T")[0] }
    setWaitingList(prev => [...prev, entry])

    if (supabaseEnabled) {
      void createWaitingListEntryInSupabase(clinic.id, data)
        .then((remoteEntry) => {
          setWaitingList((prev) => prev.map((item) => (item.id === entry.id ? remoteEntry : item)))
        })
        .catch((error) => {
          console.error("No se pudo crear entrada en lista de espera en Supabase", error)
        })
    }

    return entry
  }, [clinic.id, supabaseEnabled])

  const updateWaitingListEntry = useCallback((id: string, data: Partial<WaitingListEntry>) => {
    setWaitingList(prev => prev.map(e => e.id === id ? { ...e, ...data } : e))

    if (supabaseEnabled && isUuid(id)) {
      void updateWaitingListEntryInSupabase(id, data).catch((error) => {
        console.error("No se pudo actualizar entrada de lista de espera en Supabase", error)
      })
    }
  }, [supabaseEnabled])

  const removeFromWaitingList = useCallback((id: string) => {
    setWaitingList(prev => prev.filter(e => e.id !== id))

    if (supabaseEnabled && isUuid(id)) {
      void deleteWaitingListEntryInSupabase(id).catch((error) => {
        console.error("No se pudo eliminar entrada de lista de espera en Supabase", error)
      })
    }
  }, [supabaseEnabled])

  // Exercises
  const addExercise = useCallback((data: Omit<Exercise, "id" | "clinicId">) => {
    const exercise: Exercise = { ...data, id: generateId("ex"), clinicId: clinic.id }
    setExercises(prev => [...prev, exercise])

    if (supabaseEnabled) {
      void createExerciseInSupabase(clinic.id, data)
        .then((remoteExercise) => {
          setExercises((prev) => prev.map((item) => (item.id === exercise.id ? remoteExercise : item)))
        })
        .catch((error) => {
          console.error("No se pudo crear ejercicio en Supabase", error)
        })
    }

    return exercise
  }, [clinic.id, supabaseEnabled])

  const updateExercise = useCallback((id: string, data: Partial<Exercise>) => {
    setExercises(prev => prev.map(e => e.id === id ? { ...e, ...data } : e))

    if (supabaseEnabled && isUuid(id)) {
      void updateExerciseInSupabase(id, data).catch((error) => {
        console.error("No se pudo actualizar ejercicio en Supabase", error)
      })
    }
  }, [supabaseEnabled])

  const deleteExercise = useCallback((id: string) => {
    setExercises(prev => prev.filter(e => e.id !== id))

    if (supabaseEnabled && isUuid(id)) {
      void deleteExerciseInSupabase(id).catch((error) => {
        console.error("No se pudo eliminar ejercicio en Supabase", error)
      })
    }
  }, [supabaseEnabled])

  const addExerciseCategory = useCallback((data: Omit<ExerciseCategory, "id" | "clinicId">) => {
    const category: ExerciseCategory = { ...data, id: generateId("ecat"), clinicId: clinic.id }
    setExerciseCategories((prev) => [...prev, category].sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name)))

    if (supabaseEnabled) {
      void createExerciseCategoryInSupabase(clinic.id, data)
        .then((remoteCategory) => {
          setExerciseCategories((prev) =>
            prev
              .map((item) => (item.id === category.id ? remoteCategory : item))
              .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name)),
          )
        })
        .catch((error) => {
          console.error("No se pudo crear categoria en Supabase", error)
        })
    }

    return category
  }, [clinic.id, supabaseEnabled])

  const updateExerciseCategory = useCallback((id: string, data: Partial<ExerciseCategory>) => {
    setExerciseCategories((prev) =>
      prev
        .map((category) => (category.id === id ? { ...category, ...data } : category))
        .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name)),
    )

    if (supabaseEnabled && isUuid(id)) {
      void updateExerciseCategoryInSupabase(id, data).catch((error) => {
        console.error("No se pudo actualizar categoria en Supabase", error)
      })
    }
  }, [supabaseEnabled])

  const addExerciseSubcategory = useCallback((data: Omit<ExerciseSubcategory, "id" | "clinicId">) => {
    const subcategory: ExerciseSubcategory = { ...data, id: generateId("esub"), clinicId: clinic.id }
    setExerciseSubcategories((prev) => [...prev, subcategory].sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name)))

    if (supabaseEnabled) {
      void createExerciseSubcategoryInSupabase(clinic.id, data)
        .then((remoteSubcategory) => {
          setExerciseSubcategories((prev) =>
            prev
              .map((item) => (item.id === subcategory.id ? remoteSubcategory : item))
              .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name)),
          )
        })
        .catch((error) => {
          console.error("No se pudo crear subcategoria en Supabase", error)
        })
    }

    return subcategory
  }, [clinic.id, supabaseEnabled])

  const updateExerciseSubcategory = useCallback((id: string, data: Partial<ExerciseSubcategory>) => {
    setExerciseSubcategories((prev) =>
      prev
        .map((subcategory) => (subcategory.id === id ? { ...subcategory, ...data } : subcategory))
        .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name)),
    )

    if (supabaseEnabled && isUuid(id)) {
      void updateExerciseSubcategoryInSupabase(id, data).catch((error) => {
        console.error("No se pudo actualizar subcategoria en Supabase", error)
      })
    }
  }, [supabaseEnabled])

  // Routines
  const addRoutine = useCallback((data: Omit<Routine, "id" | "clinicId" | "createdAt" | "updatedAt">) => {
    const now = new Date().toISOString().split("T")[0]
    const routine: Routine = { ...data, id: generateId("rt"), clinicId: clinic.id, createdAt: now, updatedAt: now }
    setRoutines(prev => [routine, ...prev])

    if (supabaseEnabled) {
      void createRoutineInSupabase(clinic.id, data)
        .then((remoteRoutine) => {
          setRoutines((prev) => prev.map((item) => (item.id === routine.id ? remoteRoutine : item)))
        })
        .catch((error) => {
          console.error("No se pudo crear rutina en Supabase", error)
        })
    }

    return routine
  }, [clinic.id, supabaseEnabled])

  const updateRoutine = useCallback((id: string, data: Partial<Routine>) => {
    const now = new Date().toISOString().split("T")[0]
    setRoutines(prev => prev.map(r => r.id === id ? { ...r, ...data, updatedAt: now } : r))

    if (supabaseEnabled && isUuid(id)) {
      void updateRoutineInSupabase(id, data).catch((error) => {
        console.error("No se pudo actualizar rutina en Supabase", error)
      })
    }
  }, [supabaseEnabled])

  const deleteRoutine = useCallback((id: string) => {
    setRoutines(prev => prev.filter(r => r.id !== id))

    if (supabaseEnabled && isUuid(id)) {
      void deleteRoutineInSupabase(id).catch((error) => {
        console.error("No se pudo eliminar rutina en Supabase", error)
      })
    }
  }, [supabaseEnabled])

  // Clinic
  const updateClinic = useCallback((data: Partial<Clinic>) => {
    setClinic(prev => normalizeClinic({ ...prev, ...data } as Clinic))

    if (supabaseEnabled && isUuid(clinic.id)) {
      void updateClinicInSupabase(clinic.id, data).catch((error) => {
        console.error("No se pudo actualizar clinica en Supabase", error)
      })
    }
  }, [clinic.id, supabaseEnabled])

  const updateCurrentUser = useCallback((data: Partial<{ name: string; email: string; role: string }>) => {
    setCurrentUser((prev) => ({ ...prev, ...data }))

    if (supabaseEnabled) {
      void updateCurrentUserProfileInSupabase({
        fullName: data.name,
        jobTitle: data.role,
      }).catch((error) => {
        console.error("No se pudo actualizar perfil de usuario en Supabase", error)
      })
    }
  }, [supabaseEnabled])

  const refreshAdministrationData = useCallback(async () => {
    if (!supabaseEnabled) return
    const [nextPatients, nextPayments] = await Promise.all([
      fetchPatientsFromSupabase(clinic.id), fetchPaymentsFromSupabase(clinic.id),
    ])
    setPatients(nextPatients)
    setPayments(nextPayments)
  }, [clinic.id, supabaseEnabled])
  // Vuelve a leer lo que el asistente puede haber cargado, para que se vea sin recargar la página.
  const refreshClinicData = useCallback(async () => {
    if (!supabaseEnabled) return
    const [nextPatients, nextAppointments, nextPayments, nextSessions, nextReports, nextWaiting, nextExpenses] = await Promise.all([
      fetchPatientsFromSupabase(clinic.id), fetchAppointmentsFromSupabase(clinic.id), fetchPaymentsFromSupabase(clinic.id),
      fetchSessionsFromSupabase(clinic.id), fetchPatientReportsFromSupabase(clinic.id), fetchWaitingListFromSupabase(clinic.id), fetchExpensesFromSupabase(clinic.id),
    ])
    setPatients(nextPatients); setAppointments(nextAppointments); setPayments(nextPayments)
    setSessions(nextSessions); setPatientReports(nextReports); setWaitingList(nextWaiting); setExpenses(nextExpenses)
  }, [clinic.id, supabaseEnabled])
  const value: ClinicContextType = {
    clinic, branches, professionals, supplies, supplyMovements, patients, patientReports, sessions, dentalConsultations, appointments, payments, expenses, billingPlans, waitingList, exercises, exerciseCategories, exerciseSubcategories, routines, templates, sessionTypes,
    authReady,
    dataReady,
    isAuthenticated, currentUser,
    login, logout, refreshAdministrationData, refreshClinicData,
    addPatient, updatePatient, deletePatient, getPatient, searchPatients, addPatientReport, getPatientReports,
    addSession, updateSession, deleteSession, getPatientSessions, addSessionType, updateSessionType, deleteSessionType,
    addDentalConsultation, updateDentalConsultation, deleteDentalConsultation, getPatientDentalConsultations,
    addBranch, updateBranch, addProfessional, updateProfessional, deleteProfessional, addSupply, updateSupply, deleteSupply, addSupplyMovement,
    addAppointment, updateAppointment, deleteAppointment, getAppointmentsByDate,
    addPayment, updatePayment, deletePayment, assignSessionToPackage, getPatientPayments,
    addExpense, updateExpense, deleteExpense, addBillingPlan, updateBillingPlan, deleteBillingPlan,
    addToWaitingList, updateWaitingListEntry, removeFromWaitingList,
    addExercise, updateExercise, deleteExercise, addExerciseCategory, updateExerciseCategory, addExerciseSubcategory, updateExerciseSubcategory,
    addRoutine, updateRoutine, deleteRoutine,
    updateClinic, updateCurrentUser,
  }

  return <ClinicContext.Provider value={value}>{children}</ClinicContext.Provider>
}

export function useClinic() {
  const context = useContext(ClinicContext)
  if (!context) throw new Error("useClinic must be used within ClinicProvider")
  return context
}
