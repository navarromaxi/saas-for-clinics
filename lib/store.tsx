"use client"

import React, { createContext, useContext, useState, useCallback, useEffect, useRef } from "react"
import { assertPersistedId } from "./mutation-feedback"
import { createRetryableCreates } from "./retryable-mutation"
import { usePathname } from "next/navigation"
import { createResourceLoader, resourcesForRoute } from "./clinic-data-loading"
import type { ClinicResource } from "./clinic-data-loading"
import type { Branch, Patient, PatientReport, Session, Appointment, Payment, Expense, BillingPlan, WaitingListEntry, Exercise, ExerciseCategory, ExerciseSubcategory, Routine, Clinic, SessionType, DentalConsultation, Professional, Supply, SupplyMovement, SessionTemplate } from "./types"
import { mockClinic, mockBranches, mockProfessionals, mockSupplies, mockSupplyMovements, mockPatients, mockPatientReports, mockSessions, mockAppointments, mockPayments, mockWaitingList, mockExpenses, mockBillingPlans, mockExercises, defaultExerciseCategories, defaultExerciseSubcategories, mockRoutines, sessionTemplates as defaultTemplates, defaultSessionTypes } from "./mock-data"
import { getSupabaseClient, isSupabaseConfigured } from "./supabase/client"
import { fetchPatientsFromSupabase, fetchPatientByIdFromSupabase } from "./supabase/patients"
import { fetchSessionsFromSupabase } from "./supabase/sessions"
import { fetchAppointmentsFromSupabase } from "./supabase/appointments"
import { fetchPaymentsFromSupabase } from "./supabase/payments"
import { fetchExpensesFromSupabase } from "./supabase/expenses"
import { fetchBillingPlansFromSupabase, ensureDentalBillingPlansInSupabase } from "./supabase/plans"
import { fetchWaitingListFromSupabase } from "./supabase/waiting-list"
import { fetchExercisesFromSupabase } from "./supabase/exercises"
import { ensureDefaultExerciseTaxonomyInSupabase } from "./supabase/exercise-taxonomy"
import { fetchRoutinesFromSupabase } from "./supabase/routines"
import { ensureDefaultSessionTemplatesInSupabase } from "./supabase/session-templates"
import { initializeLocalDentalPlans } from "./default-billing-plans"
import { ensureDefaultSessionTypesInSupabase } from "./supabase/session-types"
import { getCurrentClinicContext } from "./supabase/context"
import { isUserActive } from "./supabase/auth-access"
import { updateClinicInSupabase } from "./supabase/clinics"
import { fetchBranchesFromSupabase } from "./supabase/branches"
import { fetchCurrentUserProfileFromSupabase, updateCurrentUserProfileInSupabase } from "./supabase/profile"
import { fetchPatientReportsFromSupabase } from "./supabase/patient-reports"
import { fetchDentalConsultationsFromSupabase } from "./supabase/dental-consultations"
import { fetchProfessionalsFromSupabase } from "./supabase/professionals"
import { fetchSuppliesFromSupabase, fetchSupplyMovementsFromSupabase } from "./supabase/supplies"
import { loadFromStorage, loadOptionalFromStorage, saveToStorage, normalizeClinic } from "./clinic-store/helpers"
import { useAuthActions } from "./clinic-store/auth"
import { usePatientActions } from "./clinic-store/patients"
import { useTeamActions } from "./clinic-store/team"
import { useSupplyActions } from "./clinic-store/supplies"
import { useSessionActions } from "./clinic-store/sessions"
import { useAppointmentActions } from "./clinic-store/appointments"
import { useFinanceActions } from "./clinic-store/finance"
import { useWaitingListActions } from "./clinic-store/waiting-list"
import { useExerciseActions } from "./clinic-store/exercises"
import type { ClinicContextType } from "./clinic-store/types"

const ClinicContext = createContext<ClinicContextType | null>(null)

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

  // Las acciones de cada área viven en lib/clinic-store/.
  const { login, logout } = useAuthActions({ supabaseEnabled, setIsAuthenticated })
  const { addPatient, updatePatient, deletePatient, getPatient, searchPatients, addPatientReport, getPatientReports } = usePatientActions({ supabaseEnabled, clinic, patients, setPatients, patientReports, setPatientReports, pendingCreates })
  const { addBranch, updateBranch, addProfessional, updateProfessional, deleteProfessional } = useTeamActions({ supabaseEnabled, clinic, branches, setBranches, setProfessionals })
  const { addSupply, updateSupply, deleteSupply, addSupplyMovement } = useSupplyActions({ supabaseEnabled, clinic, setSupplies, setSupplyMovements, pendingSupplyMovements })
  const { addSession, updateSession, deleteSession, getPatientSessions, addSessionType, updateSessionType, deleteSessionType, addDentalConsultation, updateDentalConsultation, deleteDentalConsultation, getPatientDentalConsultations } = useSessionActions({ supabaseEnabled, clinic, sessions, setSessions, dentalConsultations, setDentalConsultations, setSessionTypes, pendingCreates })
  const { addAppointment, updateAppointment, deleteAppointment, getAppointmentsByDate } = useAppointmentActions({ supabaseEnabled, clinic, appointments, setAppointments, setAppointmentRevision })
  const { addPayment, updatePayment, deletePayment, assignSessionToPackage, getPatientPayments, addExpense, updateExpense, deleteExpense, addBillingPlan, updateBillingPlan, deleteBillingPlan } = useFinanceActions({ supabaseEnabled, clinic, payments, setPayments, setExpenses, setBillingPlans, pendingCreates })
  const { addToWaitingList, updateWaitingListEntry, removeFromWaitingList } = useWaitingListActions({ supabaseEnabled, clinic, setWaitingList })
  const { addExercise, updateExercise, deleteExercise, addExerciseCategory, updateExerciseCategory, addExerciseSubcategory, updateExerciseSubcategory, addRoutine, updateRoutine, deleteRoutine } = useExerciseActions({ supabaseEnabled, clinic, setExercises, setExerciseCategories, setExerciseSubcategories, setRoutines })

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
