"use client"

import React, { createContext, useContext, useState, useCallback, useEffect, useRef } from "react"
import { assertPersistedId } from "./mutation-feedback"
import { createRetryableCreates } from "./retryable-mutation"
import { usePathname } from "next/navigation"
import { createResourceLoader, resourcesForRoute, type ClinicResource } from "./clinic-data-loading"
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
  fetchPatientByIdFromSupabase,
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
  ensureDentalBillingPlansInSupabase,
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
import { initializeLocalDentalPlans } from "./default-billing-plans"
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
  const [{ cachedClinic, cachedBranches, cachedProfessionals, cachedSupplies, cachedSupplyMovements, cachedPatients, cachedPatientReports, cachedSessions, cachedDentalConsultations, cachedAppointments, cachedPayments, cachedExpenses, cachedBillingPlans, cachedWaitingList, cachedExercises, cachedExerciseCategories, cachedExerciseSubcategories, cachedRoutines, cachedSessionTypes, cachedTemplates }] = useState(() => {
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
    return { cachedClinic, cachedBranches, cachedProfessionals, cachedSupplies, cachedSupplyMovements, cachedPatients, cachedPatientReports, cachedSessions, cachedDentalConsultations, cachedAppointments, cachedPayments, cachedExpenses, cachedBillingPlans, cachedWaitingList, cachedExercises, cachedExerciseCategories, cachedExerciseSubcategories, cachedRoutines, cachedSessionTypes, cachedTemplates }
  })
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
  const [billingPlans, setBillingPlans] = useState<BillingPlan[]>(() => {
    const plans = cachedBillingPlans ?? (supabaseEnabled ? [] : loadFromStorage("billingPlans", mockBillingPlans))
    return !supabaseEnabled && clinic.clinicType === "dental" ? initializeLocalDentalPlans(plans, clinic.id) : plans
  })
  const [waitingList, setWaitingList] = useState<WaitingListEntry[]>(() => cachedWaitingList ?? (supabaseEnabled ? [] : loadFromStorage("waitingList", mockWaitingList)))
  const [exercises, setExercises] = useState<Exercise[]>(() => cachedExercises ?? (supabaseEnabled ? [] : loadFromStorage("exercises", mockExercises)))
  const [exerciseCategories, setExerciseCategories] = useState<ExerciseCategory[]>(() => cachedExerciseCategories ?? (supabaseEnabled ? [] : loadFromStorage("exerciseCategories", defaultExerciseCategories)))
  const [exerciseSubcategories, setExerciseSubcategories] = useState<ExerciseSubcategory[]>(() => cachedExerciseSubcategories ?? (supabaseEnabled ? [] : loadFromStorage("exerciseSubcategories", defaultExerciseSubcategories)))
  const [routines, setRoutines] = useState<Routine[]>(() => cachedRoutines ?? (supabaseEnabled ? [] : loadFromStorage("routines", mockRoutines)))
  const [templates, setTemplates] = useState<SessionTemplate[]>(() => cachedTemplates ?? (supabaseEnabled ? [] : defaultTemplates))
  const [sessionTypes, setSessionTypes] = useState<SessionType[]>(() => cachedSessionTypes ?? (supabaseEnabled ? [] : loadFromStorage("sessionTypes", defaultSessionTypes)))
  const [authReady, setAuthReady] = useState(() => !supabaseEnabled)
  const pathname = usePathname()
  const [bootstrap, setBootstrap] = useState<{ clinicId: string; error: string | null } | null>(null)
  const [routeLoad, setRouteLoad] = useState<{ key: string; error: string | null } | null>(null)
  const [loadAttempt, setLoadAttempt] = useState(0)
  const [bootstrapAttempt, setBootstrapAttempt] = useState(0)
  const [appointmentRevision, setAppointmentRevision] = useState(0)
  const [dataRevision, setDataRevision] = useState(0)
  const pendingSupplyMovements = useRef(new Map<string, string>())
  const pendingCreates = useRef(createRetryableCreates())
  const resources = useRef(createResourceLoader<ClinicResource>())
  const loadScope = useRef(0)
  const bootstrapReady = !supabaseEnabled || Boolean(bootstrap?.clinicId)
  const routeKey = (bootstrap?.clinicId ?? "") + ":" + pathname + ":" + loadAttempt
  const dataError = bootstrap?.error || (routeLoad?.key === routeKey ? routeLoad.error : null)
  const dataReady = !supabaseEnabled || (bootstrapReady && routeLoad?.key === routeKey && !dataError)
  const retryDataLoad = useCallback(() => {
    if (bootstrap?.error) { setBootstrap(null); setBootstrapAttempt((value) => value + 1) }
    else setLoadAttempt((value) => value + 1)
  }, [bootstrap])
  const [isAuthenticated, setIsAuthenticated] = useState(false)
  const [currentUser, setCurrentUser] = useState(() =>
    loadFromStorage("currentUser", { name: "Dra. Laura Mendez", email: "laura@fisiointegral.com", role: "Fisioterapeuta" }),
  )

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
        setBootstrap(null)
        setRouteLoad(null)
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

      setIsAuthenticated(true)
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
    const scope = ++loadScope.current
    resources.current = createResourceLoader<ClinicResource>()
    const initialize = async () => {
      try {
        const context = await getCurrentClinicContext()
        const [remoteBranches, profile] = await Promise.all([
          fetchBranchesFromSupabase(context.clinicId),
          fetchCurrentUserProfileFromSupabase().catch(() => null),
        ])
        if (cancelled) return
        setClinic((prev) => ({ ...prev, id: context.clinicId, name: context.clinicName,
          logo: context.clinicLogo, subscriptionPlan: context.clinicSubscriptionPlan, clinicType: context.clinicType }))
        setBranches(remoteBranches)
        if (profile) setCurrentUser((prev) => ({ ...prev, name: profile.fullName || prev.name, role: profile.jobTitle || prev.role }))
        setBootstrap({ clinicId: context.clinicId, error: null })
      } catch (error) {
        console.error("No se pudo cargar la clínica", error)
        if (!cancelled) setBootstrap({ clinicId: "", error: "No se pudo cargar la clínica" })
      }
    }
    void initialize()
    return () => { cancelled = true; loadScope.current = scope + 1 }
  }, [isAuthenticated, supabaseEnabled, bootstrapAttempt])

  useEffect(() => {
    if (!supabaseEnabled || !isAuthenticated || !bootstrap?.clinicId) return
    let cancelled = false
    const scope = loadScope.current
    const clinicId = bootstrap.clinicId
    const isCurrent = () => scope === loadScope.current
    const fetchResource = async (resource: ClinicResource) => {
      if (resource.startsWith("patient:")) {
        const patient = await fetchPatientByIdFromSupabase(clinicId, resource.slice("patient:".length))
        if (isCurrent()) setPatients((prev) => [...prev.filter((item) => item.id !== patient.id), patient])
        return
      }
      switch (resource) {
        case "professionals": { const data = await fetchProfessionalsFromSupabase(clinicId); if (isCurrent()) setProfessionals(data); break }
        case "supplies": { const data = await fetchSuppliesFromSupabase(clinicId); if (isCurrent()) setSupplies(data); break }
        case "supplyMovements": { const data = await fetchSupplyMovementsFromSupabase(clinicId); if (isCurrent()) setSupplyMovements(data); break }
        case "patients": {
          const data = await fetchPatientsFromSupabase(clinicId)
          if (isCurrent()) setPatients((prev) => {
            const attachments = new Map(prev.map((patient) => [patient.id, patient.attachments]))
            return data.map((patient) => ({ ...patient, attachments: attachments.get(patient.id) ?? patient.attachments }))
          })
          break
        }
        case "patientReports": { const data = await fetchPatientReportsFromSupabase(clinicId); if (isCurrent()) setPatientReports(data); break }
        case "sessions": { const data = await fetchSessionsFromSupabase(clinicId); if (isCurrent()) setSessions(data); break }
        case "dentalConsultations": { const data = await fetchDentalConsultationsFromSupabase(clinicId); if (isCurrent()) setDentalConsultations(data); break }
        case "appointments": { const data = await fetchAppointmentsFromSupabase(clinicId); if (isCurrent()) setAppointments(data); break }
        case "payments": { const data = await fetchPaymentsFromSupabase(clinicId); if (isCurrent()) setPayments(data); break }
        case "expenses": { const data = await fetchExpensesFromSupabase(clinicId); if (isCurrent()) setExpenses(data); break }
        case "billingPlans": { const data = await (clinic.clinicType === "dental" ? ensureDentalBillingPlansInSupabase(clinicId) : fetchBillingPlansFromSupabase(clinicId)); if (isCurrent()) setBillingPlans(data); break }
        case "waitingList": { const data = await fetchWaitingListFromSupabase(clinicId); if (isCurrent()) setWaitingList(data); break }
        case "exercises": { const data = await fetchExercisesFromSupabase(clinicId); if (isCurrent()) setExercises(data); break }
        case "routines": { const data = await fetchRoutinesFromSupabase(clinicId); if (isCurrent()) setRoutines(data); break }
        case "templates": { const data = await ensureDefaultSessionTemplatesInSupabase(clinicId, defaultTemplates); if (isCurrent()) setTemplates(data); break }
        case "sessionTypes": { const data = await ensureDefaultSessionTypesInSupabase(clinicId, defaultSessionTypes); if (isCurrent()) setSessionTypes(data); break }
        case "taxonomy": {
          const data = await ensureDefaultExerciseTaxonomyInSupabase(clinicId, defaultExerciseCategories, defaultExerciseSubcategories)
          if (isCurrent()) { setExerciseCategories(data.categories); setExerciseSubcategories(data.subcategories) }
          break
        }
      }
    }
    void resources.current.load(resourcesForRoute(pathname, clinic.clinicType === "dental"), fetchResource).then(
      () => { if (!cancelled && isCurrent()) setRouteLoad({ key: routeKey, error: null }) },
      (error: unknown) => {
        console.error("No se pudieron cargar los datos de la pantalla", error)
        if (!cancelled && isCurrent()) setRouteLoad({ key: routeKey, error: "No se pudieron cargar los datos" })
      },
    )
    return () => { cancelled = true }
  }, [bootstrap, clinic.clinicType, isAuthenticated, pathname, routeKey, supabaseEnabled])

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
  const addPatient = useCallback(async (data: Omit<Patient, "id" | "clinicId" | "createdAt" | "updatedAt">) => {
    const now = new Date().toISOString().split("T")[0]
    const patient: Patient = supabaseEnabled ? await pendingCreates.current.run(
      JSON.stringify(["patient", clinic.id, data]), (id) => createPatientInSupabase(clinic.id, data, id),
    ) : {
      ...data,
      attachments: data.attachments ?? [],
      id: generateId("pat"),
      clinicId: clinic.id,
      createdAt: now,
      updatedAt: now,
    }
    setPatients(prev => [...prev.filter((item) => item.id !== patient.id), patient])

    return patient
  }, [clinic.id, supabaseEnabled])

  const updatePatient = useCallback(async (id: string, data: Partial<Patient>) => {
    if (supabaseEnabled) {
      assertPersistedId(id)
      await updatePatientInSupabase(id, { ...data, clinicId: clinic.id })
    }
    setPatients(prev => prev.map(p => p.id === id ? { ...p, ...data, updatedAt: new Date().toISOString().split("T")[0] } : p))

  }, [clinic.id, supabaseEnabled])

  const deletePatient = useCallback(async (id: string) => {
    if (supabaseEnabled) {
      assertPersistedId(id)
      await deletePatientInSupabase(id)
    }
    setPatients(prev => prev.filter(p => p.id !== id))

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

  const addBranch = useCallback(async (data: Omit<Branch, "id" | "clinicId">) => {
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

    const branch: Branch = supabaseEnabled ? await createBranchInSupabase(clinic.id, normalizedData) : {
      ...normalizedData,
      id: generateId("branch"),
      clinicId: clinic.id,
    }

    setBranches((prev) => [...prev, branch].sort((a, b) => Number(b.isPrimary) - Number(a.isPrimary) || a.name.localeCompare(b.name)))

    return branch
  }, [branches.length, clinic.id, clinic.subscriptionPlan, supabaseEnabled])

  const updateBranch = useCallback(async (id: string, data: Partial<Branch>) => {
    const normalizedData: Partial<Branch> = {
      ...data,
      ...(data.onlineBookingSlug !== undefined
        ? { onlineBookingSlug: data.onlineBookingSlug ? normalizeOnlineBookingSlug(data.onlineBookingSlug) : undefined }
        : {}),
    }

    if (supabaseEnabled) {
      assertPersistedId(id)
      await updateBranchInSupabase(id, normalizedData)
    }
    setBranches((prev) =>
      prev
        .map((branch) => (branch.id === id ? { ...branch, ...normalizedData } : branch))
        .sort((a, b) => Number(b.isPrimary) - Number(a.isPrimary) || a.name.localeCompare(b.name)),
    )

  }, [supabaseEnabled])

  const addProfessional = useCallback(async (data: Omit<Professional, "id" | "clinicId" | "createdAt" | "updatedAt">) => {
    const now = new Date().toISOString().split("T")[0]
    const professional: Professional = supabaseEnabled ? await createProfessionalInSupabase(clinic.id, data) : {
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

    return professional
  }, [clinic.id, supabaseEnabled])

  const updateProfessional = useCallback(async (id: string, data: Partial<Professional>) => {
    const now = new Date().toISOString().split("T")[0]

    if (supabaseEnabled) {
      assertPersistedId(id)
      await updateProfessionalInSupabase(id, data)
    }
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

  }, [supabaseEnabled])

  const deleteProfessional = useCallback(async (id: string) => {
    if (supabaseEnabled) {
      assertPersistedId(id)
      await deleteProfessionalInSupabase(id)
    }
    setProfessionals((prev) => prev.filter((professional) => professional.id !== id))

  }, [supabaseEnabled])

  const addSupply = useCallback(async (data: Omit<Supply, "id" | "clinicId" | "createdAt" | "updatedAt">) => {
    const now = new Date().toISOString().split("T")[0]
    const supply: Supply = supabaseEnabled ? await createSupplyInSupabase(clinic.id, data) : {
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

    return supply
  }, [clinic.id, supabaseEnabled])

  const updateSupply = useCallback(async (id: string, data: Partial<Supply>) => {
    const now = new Date().toISOString().split("T")[0]

    if (supabaseEnabled) {
      assertPersistedId(id)
      await updateSupplyInSupabase(id, data)
    }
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

  }, [supabaseEnabled])

  const deleteSupply = useCallback(async (id: string) => {
    if (supabaseEnabled) {
      assertPersistedId(id)
      await deleteSupplyInSupabase(id)
    }
    setSupplies((prev) => prev.filter((supply) => supply.id !== id))
    setSupplyMovements((prev) => prev.filter((movement) => movement.supplyId !== id))

  }, [supabaseEnabled])

  const addSupplyMovement = useCallback(async (data: Omit<SupplyMovement, "id" | "clinicId" | "createdAt">) => {
    const createdAt = new Date().toISOString().split("T")[0]
    const key = JSON.stringify([clinic.id, data])
    let movementId = pendingSupplyMovements.current.get(key)
    if (supabaseEnabled && !movementId) {
      movementId = crypto.randomUUID()
      pendingSupplyMovements.current.set(key, movementId)
    }
    const movement: SupplyMovement = supabaseEnabled
      ? await createSupplyMovementInSupabase(clinic.id, data, movementId)
      : {
      ...data,
      id: generateId("supmov"),
      clinicId: clinic.id,
      notes: data.notes?.trim() || undefined,
      createdAt,
    }

    if (supabaseEnabled) {
      assertPersistedId(data.supplyId)
      await updateSupplyInSupabase(data.supplyId, { currentStock: data.newStock })
      pendingSupplyMovements.current.delete(key)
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

    return movement
  }, [clinic.id, supabaseEnabled])

  // Sessions
  const addSession = useCallback(async (data: Omit<Session, "id" | "clinicId" | "createdAt">) => {
    const session: Session = supabaseEnabled ? await pendingCreates.current.run(JSON.stringify(["session", clinic.id, data]), (id) => createSessionInSupabase(clinic.id, data, id)) : { ...data, id: generateId("ses"), clinicId: clinic.id, createdAt: new Date().toISOString().split("T")[0] }
    setSessions(prev => [...prev.filter((item) => item.id !== session.id), session])

    return session
  }, [clinic.id, supabaseEnabled])

  const updateSession = useCallback(async (id: string, data: Partial<Session>) => {
    if (supabaseEnabled) {
      assertPersistedId(id)
      await updateSessionInSupabase(id, { ...data, clinicId: clinic.id })
    }
    setSessions(prev => prev.map(s => s.id === id ? { ...s, ...data } : s))

  }, [clinic.id, supabaseEnabled])

  const deleteSession = useCallback(async (id: string) => {
    if (supabaseEnabled) {
      assertPersistedId(id)
      await deleteSessionInSupabase(id)
    }
    setSessions(prev => prev.filter(s => s.id !== id))

  }, [supabaseEnabled])

  const getPatientSessions = useCallback((patientId: string) => {
    return sessions.filter(s => s.patientId === patientId).sort((a, b) => b.date.localeCompare(a.date))
  }, [sessions])

  const addSessionType = useCallback(async (data: Omit<SessionType, "id" | "clinicId">) => {
    const sessionType: SessionType = supabaseEnabled ? await createSessionTypeInSupabase(clinic.id, data) : {
      ...data,
      id: generateId("stype"),
      clinicId: clinic.id,
    }
    setSessionTypes((prev) =>
      [...prev, sessionType].sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name)),
    )

    return sessionType
  }, [clinic.id, supabaseEnabled])

  const updateSessionType = useCallback(async (id: string, data: Partial<SessionType>) => {
    if (supabaseEnabled) {
      assertPersistedId(id)
      await updateSessionTypeInSupabase(id, data)
    }
    setSessionTypes((prev) =>
      prev
        .map((item) => (item.id === id ? { ...item, ...data } : item))
        .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name)),
    )

  }, [supabaseEnabled])

  const deleteSessionType = useCallback(async (id: string) => {
    if (supabaseEnabled) {
      assertPersistedId(id)
      await deleteSessionTypeInSupabase(id)
    }
    setSessionTypes((prev) => prev.filter((item) => item.id !== id))

  }, [supabaseEnabled])

  const addDentalConsultation = useCallback(async (data: Omit<DentalConsultation, "id" | "clinicId" | "createdAt">) => {
    if (supabaseEnabled) {
      const remoteConsultation = await pendingCreates.current.run(
        JSON.stringify(["dental-consultation", clinic.id, data]),
        (id) => createDentalConsultationInSupabase(clinic.id, data, id),
      )
      setDentalConsultations((prev) => [remoteConsultation, ...prev.filter((item) => item.id !== remoteConsultation.id)])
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

  const updateDentalConsultation = useCallback(async (id: string, data: Partial<DentalConsultation>) => {
    if (supabaseEnabled) {
      assertPersistedId(id)
      await updateDentalConsultationInSupabase(id, data)
    }
    setDentalConsultations((prev) =>
      prev
        .map((consultation) => (consultation.id === id ? { ...consultation, ...data } : consultation))
        .sort((a, b) => b.date.localeCompare(a.date)),
    )

  }, [supabaseEnabled])

  const deleteDentalConsultation = useCallback(async (id: string) => {
    if (supabaseEnabled) {
      assertPersistedId(id)
      await deleteDentalConsultationInSupabase(id)
    }
    setDentalConsultations((prev) => prev.filter((consultation) => consultation.id !== id))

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
      setAppointmentRevision((value) => value + 1)
      return remoteAppointment
    }

    const appointment: Appointment = { ...data, id: generateId("apt"), clinicId: clinic.id }
    setAppointments(prev => [...prev, appointment])
    return appointment
  }, [clinic.id, supabaseEnabled])

  const updateAppointment = useCallback(async (id: string, data: Partial<Appointment>) => {
    if (supabaseEnabled) {
      assertPersistedId(id)
      await updateAppointmentInSupabase(id, data)
    }
    setAppointmentRevision((value) => value + 1)
    setAppointments(prev => prev.map(a => a.id === id ? { ...a, ...data } : a))

  }, [supabaseEnabled])

  const deleteAppointment = useCallback(async (id: string) => {
    if (supabaseEnabled) {
      assertPersistedId(id)
      await deleteAppointmentInSupabase(id)
    }
    setAppointmentRevision((value) => value + 1)
    setAppointments(prev => prev.filter(a => a.id !== id))

  }, [supabaseEnabled])

  const getAppointmentsByDate = useCallback((date: string) => {
    return appointments.filter(a => a.date === date).sort((a, b) => a.startTime.localeCompare(b.startTime))
  }, [appointments])

  // Payments
  const addPayment = useCallback(async (data: Omit<Payment, "id" | "clinicId">) => {
    const payment: Payment = supabaseEnabled ? await pendingCreates.current.run(
      JSON.stringify(["payment", clinic.id, data]), (id) => createPaymentInSupabase(clinic.id, data, id),
    ) : { ...data, id: generateId("pay"), clinicId: clinic.id }
    setPayments(prev => [...prev.filter((item) => item.id !== payment.id), payment])

    return payment
  }, [clinic.id, supabaseEnabled])

  const updatePayment = useCallback(async (id: string, data: Partial<Payment>) => {
    if (supabaseEnabled) {
      assertPersistedId(id)
      await updatePaymentInSupabase(id, data)
    }
    setPayments(prev => prev.map(p => p.id === id ? { ...p, ...data } : p))

  }, [supabaseEnabled])

  const deletePayment = useCallback(async (id: string) => {
    if (supabaseEnabled) {
      assertPersistedId(id)
      await deletePaymentInSupabase(id)
    }
    setPayments(prev => prev.filter(p => p.id !== id))

  }, [supabaseEnabled])

  const assignSessionToPackage = useCallback(async (sessionId: string, paymentId?: string) => {
    const nextPayments = reassignSessionPackage(payments, sessionId, paymentId)

    if (supabaseEnabled) {
      const changedPayments = nextPayments.filter((nextPayment) => {
        const previousPayment = payments.find((payment) => payment.id === nextPayment.id)
        const previousLinked = previousPayment?.linkedSessionIds ?? []
        const nextLinked = nextPayment.linkedSessionIds ?? []
        return JSON.stringify(previousLinked) !== JSON.stringify(nextLinked)
      })

      try {
        for (const payment of changedPayments) {
          assertPersistedId(payment.id)
          await updatePaymentInSupabase(payment.id, {
            linkedSessionIds: payment.linkedSessionIds ?? [],
            paymentKind: payment.paymentKind,
          })
        }
      } catch (error) {
        const current = await fetchPaymentsFromSupabase(clinic.id).catch(() => null)
        if (current) setPayments(current)
        throw error
      }
    }
    setPayments(nextPayments)
  }, [clinic.id, payments, supabaseEnabled])

  const getPatientPayments = useCallback((patientId: string) => {
    return payments.filter(p => p.patientId === patientId).sort((a, b) => b.date.localeCompare(a.date))
  }, [payments])

  // Expenses
  const addExpense = useCallback(async (data: Omit<Expense, "id" | "clinicId">) => {
    const expense: Expense = supabaseEnabled ? await createExpenseInSupabase(clinic.id, data) : { ...data, id: generateId("exp"), clinicId: clinic.id }
    setExpenses(prev => [...prev, expense])

    return expense
  }, [clinic.id, supabaseEnabled])

  const updateExpense = useCallback(async (id: string, data: Partial<Expense>) => {
    if (supabaseEnabled) {
      assertPersistedId(id)
      await updateExpenseInSupabase(id, data)
    }
    setExpenses(prev => prev.map(e => e.id === id ? { ...e, ...data } : e))

  }, [supabaseEnabled])

  const deleteExpense = useCallback(async (id: string) => {
    if (supabaseEnabled) {
      assertPersistedId(id)
      await deleteExpenseInSupabase(id)
    }
    setExpenses(prev => prev.filter(e => e.id !== id))

  }, [supabaseEnabled])

  const addBillingPlan = useCallback(async (data: Omit<BillingPlan, "id" | "clinicId" | "createdAt" | "updatedAt">) => {
    const now = new Date().toISOString().split("T")[0]
    const plan: BillingPlan = supabaseEnabled ? await createBillingPlanInSupabase(clinic.id, data) : { ...data, id: generateId("plan"), clinicId: clinic.id, createdAt: now, updatedAt: now }
    setBillingPlans((prev) => [plan, ...prev])

    return plan
  }, [clinic.id, supabaseEnabled])

  const updateBillingPlan = useCallback(async (id: string, data: Partial<BillingPlan>) => {
    const now = new Date().toISOString().split("T")[0]
    if (supabaseEnabled) {
      assertPersistedId(id)
      await updateBillingPlanInSupabase(id, data)
    }
    setBillingPlans((prev) => prev.map((plan) => (plan.id === id ? { ...plan, ...data, updatedAt: now } : plan)))

  }, [supabaseEnabled])

  const deleteBillingPlan = useCallback(async (id: string) => {
    if (supabaseEnabled) {
      assertPersistedId(id)
      await deleteBillingPlanInSupabase(id)
    }
    setBillingPlans((prev) => prev.filter((plan) => plan.id !== id))

  }, [supabaseEnabled])

  // Waiting List
  const addToWaitingList = useCallback(async (data: Omit<WaitingListEntry, "id" | "clinicId" | "addedAt">) => {
    const entry: WaitingListEntry = supabaseEnabled ? await createWaitingListEntryInSupabase(clinic.id, data) : { ...data, id: generateId("wl"), clinicId: clinic.id, addedAt: new Date().toISOString().split("T")[0] }
    setWaitingList(prev => [...prev, entry])

    return entry
  }, [clinic.id, supabaseEnabled])

  const updateWaitingListEntry = useCallback(async (id: string, data: Partial<WaitingListEntry>) => {
    if (supabaseEnabled) {
      assertPersistedId(id)
      await updateWaitingListEntryInSupabase(id, data)
    }
    setWaitingList(prev => prev.map(e => e.id === id ? { ...e, ...data } : e))

  }, [supabaseEnabled])

  const removeFromWaitingList = useCallback(async (id: string) => {
    if (supabaseEnabled) {
      assertPersistedId(id)
      await deleteWaitingListEntryInSupabase(id)
    }
    setWaitingList(prev => prev.filter(e => e.id !== id))

  }, [supabaseEnabled])

  // Exercises
  const addExercise = useCallback(async (data: Omit<Exercise, "id" | "clinicId">) => {
    const exercise: Exercise = supabaseEnabled ? await createExerciseInSupabase(clinic.id, data) : { ...data, id: generateId("ex"), clinicId: clinic.id }
    setExercises(prev => [...prev, exercise])

    return exercise
  }, [clinic.id, supabaseEnabled])

  const updateExercise = useCallback(async (id: string, data: Partial<Exercise>) => {
    if (supabaseEnabled) {
      assertPersistedId(id)
      await updateExerciseInSupabase(id, data)
    }
    setExercises(prev => prev.map(e => e.id === id ? { ...e, ...data } : e))

  }, [supabaseEnabled])

  const deleteExercise = useCallback(async (id: string) => {
    if (supabaseEnabled) {
      assertPersistedId(id)
      await deleteExerciseInSupabase(id)
    }
    setExercises(prev => prev.filter(e => e.id !== id))

  }, [supabaseEnabled])

  const addExerciseCategory = useCallback(async (data: Omit<ExerciseCategory, "id" | "clinicId">) => {
    const category: ExerciseCategory = supabaseEnabled ? await createExerciseCategoryInSupabase(clinic.id, data) : { ...data, id: generateId("ecat"), clinicId: clinic.id }
    setExerciseCategories((prev) => [...prev, category].sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name)))

    return category
  }, [clinic.id, supabaseEnabled])

  const updateExerciseCategory = useCallback(async (id: string, data: Partial<ExerciseCategory>) => {
    if (supabaseEnabled) {
      assertPersistedId(id)
      await updateExerciseCategoryInSupabase(id, data)
    }
    setExerciseCategories((prev) =>
      prev
        .map((category) => (category.id === id ? { ...category, ...data } : category))
        .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name)),
    )

  }, [supabaseEnabled])

  const addExerciseSubcategory = useCallback(async (data: Omit<ExerciseSubcategory, "id" | "clinicId">) => {
    const subcategory: ExerciseSubcategory = supabaseEnabled ? await createExerciseSubcategoryInSupabase(clinic.id, data) : { ...data, id: generateId("esub"), clinicId: clinic.id }
    setExerciseSubcategories((prev) => [...prev, subcategory].sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name)))

    return subcategory
  }, [clinic.id, supabaseEnabled])

  const updateExerciseSubcategory = useCallback(async (id: string, data: Partial<ExerciseSubcategory>) => {
    if (supabaseEnabled) {
      assertPersistedId(id)
      await updateExerciseSubcategoryInSupabase(id, data)
    }
    setExerciseSubcategories((prev) =>
      prev
        .map((subcategory) => (subcategory.id === id ? { ...subcategory, ...data } : subcategory))
        .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name)),
    )

  }, [supabaseEnabled])

  // Routines
  const addRoutine = useCallback(async (data: Omit<Routine, "id" | "clinicId" | "createdAt" | "updatedAt">) => {
    const now = new Date().toISOString().split("T")[0]
    const routine: Routine = supabaseEnabled ? await createRoutineInSupabase(clinic.id, data) : { ...data, id: generateId("rt"), clinicId: clinic.id, createdAt: now, updatedAt: now }
    setRoutines(prev => [routine, ...prev])

    return routine
  }, [clinic.id, supabaseEnabled])

  const updateRoutine = useCallback(async (id: string, data: Partial<Routine>) => {
    const now = new Date().toISOString().split("T")[0]
    if (supabaseEnabled) {
      assertPersistedId(id)
      await updateRoutineInSupabase(id, data)
    }
    setRoutines(prev => prev.map(r => r.id === id ? { ...r, ...data, updatedAt: now } : r))

  }, [supabaseEnabled])

  const deleteRoutine = useCallback(async (id: string) => {
    if (supabaseEnabled) {
      assertPersistedId(id)
      await deleteRoutineInSupabase(id)
    }
    setRoutines(prev => prev.filter(r => r.id !== id))

  }, [supabaseEnabled])

  // Clinic
  const updateClinic = useCallback(async (data: Partial<Clinic>) => {
    if (supabaseEnabled) {
      assertPersistedId(clinic.id)
      await updateClinicInSupabase(clinic.id, data)
    }
    setClinic(prev => normalizeClinic({ ...prev, ...data } as Clinic))

  }, [clinic.id, supabaseEnabled])

  const updateCurrentUser = useCallback(async (data: Partial<{ name: string; email: string; role: string }>) => {
    if (supabaseEnabled) {
      await updateCurrentUserProfileInSupabase({
        fullName: data.name,
        jobTitle: data.role,
      })
    }
    setCurrentUser((prev) => ({ ...prev, ...data }))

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
    // Las pantallas con consultas propias (agenda, pacientes, reportes) vuelven a pedir sus datos.
    setAppointmentRevision((value) => value + 1)
    setDataRevision((value) => value + 1)
  }, [clinic.id, supabaseEnabled])
  const value: ClinicContextType = {
    clinic, branches, professionals, supplies, supplyMovements, patients, patientReports, sessions, dentalConsultations, appointments, payments, expenses, billingPlans, waitingList, exercises, exerciseCategories, exerciseSubcategories, routines, templates, sessionTypes,
    authReady,
    dataReady, bootstrapReady, dataError, retryDataLoad, appointmentRevision, dataRevision,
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
