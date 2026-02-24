"use client"

import React, { createContext, useContext, useState, useCallback, useEffect } from "react"
import type {
  Patient,
  Session,
  Appointment,
  Payment,
  WaitingListEntry,
  Exercise,
  Clinic,
} from "./types"
import {
  mockClinic,
  mockPatients,
  mockSessions,
  mockAppointments,
  mockPayments,
  mockWaitingList,
  mockExercises,
  sessionTemplates as defaultTemplates,
} from "./mock-data"
import type { SessionTemplate } from "./types"

interface ClinicState {
  clinic: Clinic
  patients: Patient[]
  sessions: Session[]
  appointments: Appointment[]
  payments: Payment[]
  waitingList: WaitingListEntry[]
  exercises: Exercise[]
  templates: SessionTemplate[]
  isAuthenticated: boolean
  currentUser: { name: string; email: string; role: string }
}

interface ClinicActions {
  // Auth
  login: (email: string, password: string) => boolean
  logout: () => void
  // Patients
  addPatient: (patient: Omit<Patient, "id" | "clinicId" | "createdAt" | "updatedAt">) => Patient
  updatePatient: (id: string, data: Partial<Patient>) => void
  deletePatient: (id: string) => void
  getPatient: (id: string) => Patient | undefined
  searchPatients: (query: string) => Patient[]
  // Sessions
  addSession: (session: Omit<Session, "id" | "clinicId" | "createdAt">) => Session
  updateSession: (id: string, data: Partial<Session>) => void
  deleteSession: (id: string) => void
  getPatientSessions: (patientId: string) => Session[]
  // Appointments
  addAppointment: (appointment: Omit<Appointment, "id" | "clinicId">) => Appointment
  updateAppointment: (id: string, data: Partial<Appointment>) => void
  deleteAppointment: (id: string) => void
  getAppointmentsByDate: (date: string) => Appointment[]
  // Payments
  addPayment: (payment: Omit<Payment, "id" | "clinicId">) => Payment
  updatePayment: (id: string, data: Partial<Payment>) => void
  deletePayment: (id: string) => void
  getPatientPayments: (patientId: string) => Payment[]
  // Waiting List
  addToWaitingList: (entry: Omit<WaitingListEntry, "id" | "clinicId" | "addedAt">) => WaitingListEntry
  updateWaitingListEntry: (id: string, data: Partial<WaitingListEntry>) => void
  removeFromWaitingList: (id: string) => void
  // Exercises
  addExercise: (exercise: Omit<Exercise, "id" | "clinicId">) => Exercise
  updateExercise: (id: string, data: Partial<Exercise>) => void
  deleteExercise: (id: string) => void
  // Clinic
  updateClinic: (data: Partial<Clinic>) => void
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

function saveToStorage<T>(key: string, value: T): void {
  if (typeof window === "undefined") return
  try {
    localStorage.setItem(`kinesioapp_${key}`, JSON.stringify(value))
  } catch {
    // Storage full or not available
  }
}

export function ClinicProvider({ children }: { children: React.ReactNode }) {
  const [clinic, setClinic] = useState<Clinic>(() => loadFromStorage("clinic", mockClinic))
  const [patients, setPatients] = useState<Patient[]>(() => loadFromStorage("patients", mockPatients))
  const [sessions, setSessions] = useState<Session[]>(() => loadFromStorage("sessions", mockSessions))
  const [appointments, setAppointments] = useState<Appointment[]>(() => loadFromStorage("appointments", mockAppointments))
  const [payments, setPayments] = useState<Payment[]>(() => loadFromStorage("payments", mockPayments))
  const [waitingList, setWaitingList] = useState<WaitingListEntry[]>(() => loadFromStorage("waitingList", mockWaitingList))
  const [exercises, setExercises] = useState<Exercise[]>(() => loadFromStorage("exercises", mockExercises))
  const [templates] = useState<SessionTemplate[]>(defaultTemplates)
  const [isAuthenticated, setIsAuthenticated] = useState(() => loadFromStorage("isAuthenticated", false))
  const [currentUser] = useState({ name: "Dra. Laura Mendez", email: "laura@fisiointegral.com", role: "Fisioterapeuta" })

  // Persist to localStorage
  useEffect(() => { saveToStorage("clinic", clinic) }, [clinic])
  useEffect(() => { saveToStorage("patients", patients) }, [patients])
  useEffect(() => { saveToStorage("sessions", sessions) }, [sessions])
  useEffect(() => { saveToStorage("appointments", appointments) }, [appointments])
  useEffect(() => { saveToStorage("payments", payments) }, [payments])
  useEffect(() => { saveToStorage("waitingList", waitingList) }, [waitingList])
  useEffect(() => { saveToStorage("exercises", exercises) }, [exercises])
  useEffect(() => { saveToStorage("isAuthenticated", isAuthenticated) }, [isAuthenticated])

  const login = useCallback((_email: string, _password: string) => {
    setIsAuthenticated(true)
    return true
  }, [])

  const logout = useCallback(() => {
    setIsAuthenticated(false)
  }, [])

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
    return patient
  }, [clinic.id])

  const updatePatient = useCallback((id: string, data: Partial<Patient>) => {
    setPatients(prev => prev.map(p => p.id === id ? { ...p, ...data, updatedAt: new Date().toISOString().split("T")[0] } : p))
  }, [])

  const deletePatient = useCallback((id: string) => {
    setPatients(prev => prev.filter(p => p.id !== id))
  }, [])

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

  // Sessions
  const addSession = useCallback((data: Omit<Session, "id" | "clinicId" | "createdAt">) => {
    const session: Session = { ...data, id: generateId("ses"), clinicId: clinic.id, createdAt: new Date().toISOString().split("T")[0] }
    setSessions(prev => [...prev, session])
    return session
  }, [clinic.id])

  const updateSession = useCallback((id: string, data: Partial<Session>) => {
    setSessions(prev => prev.map(s => s.id === id ? { ...s, ...data } : s))
  }, [])

  const deleteSession = useCallback((id: string) => {
    setSessions(prev => prev.filter(s => s.id !== id))
  }, [])

  const getPatientSessions = useCallback((patientId: string) => {
    return sessions.filter(s => s.patientId === patientId).sort((a, b) => b.date.localeCompare(a.date))
  }, [sessions])

  // Appointments
  const addAppointment = useCallback((data: Omit<Appointment, "id" | "clinicId">) => {
    const appointment: Appointment = { ...data, id: generateId("apt"), clinicId: clinic.id }
    setAppointments(prev => [...prev, appointment])
    return appointment
  }, [clinic.id])

  const updateAppointment = useCallback((id: string, data: Partial<Appointment>) => {
    setAppointments(prev => prev.map(a => a.id === id ? { ...a, ...data } : a))
  }, [])

  const deleteAppointment = useCallback((id: string) => {
    setAppointments(prev => prev.filter(a => a.id !== id))
  }, [])

  const getAppointmentsByDate = useCallback((date: string) => {
    return appointments.filter(a => a.date === date).sort((a, b) => a.startTime.localeCompare(b.startTime))
  }, [appointments])

  // Payments
  const addPayment = useCallback((data: Omit<Payment, "id" | "clinicId">) => {
    const payment: Payment = { ...data, id: generateId("pay"), clinicId: clinic.id }
    setPayments(prev => [...prev, payment])
    return payment
  }, [clinic.id])

  const updatePayment = useCallback((id: string, data: Partial<Payment>) => {
    setPayments(prev => prev.map(p => p.id === id ? { ...p, ...data } : p))
  }, [])

  const deletePayment = useCallback((id: string) => {
    setPayments(prev => prev.filter(p => p.id !== id))
  }, [])

  const getPatientPayments = useCallback((patientId: string) => {
    return payments.filter(p => p.patientId === patientId).sort((a, b) => b.date.localeCompare(a.date))
  }, [payments])

  // Waiting List
  const addToWaitingList = useCallback((data: Omit<WaitingListEntry, "id" | "clinicId" | "addedAt">) => {
    const entry: WaitingListEntry = { ...data, id: generateId("wl"), clinicId: clinic.id, addedAt: new Date().toISOString().split("T")[0] }
    setWaitingList(prev => [...prev, entry])
    return entry
  }, [clinic.id])

  const updateWaitingListEntry = useCallback((id: string, data: Partial<WaitingListEntry>) => {
    setWaitingList(prev => prev.map(e => e.id === id ? { ...e, ...data } : e))
  }, [])

  const removeFromWaitingList = useCallback((id: string) => {
    setWaitingList(prev => prev.filter(e => e.id !== id))
  }, [])

  // Exercises
  const addExercise = useCallback((data: Omit<Exercise, "id" | "clinicId">) => {
    const exercise: Exercise = { ...data, id: generateId("ex"), clinicId: clinic.id }
    setExercises(prev => [...prev, exercise])
    return exercise
  }, [clinic.id])

  const updateExercise = useCallback((id: string, data: Partial<Exercise>) => {
    setExercises(prev => prev.map(e => e.id === id ? { ...e, ...data } : e))
  }, [])

  const deleteExercise = useCallback((id: string) => {
    setExercises(prev => prev.filter(e => e.id !== id))
  }, [])

  // Clinic
  const updateClinic = useCallback((data: Partial<Clinic>) => {
    setClinic(prev => ({ ...prev, ...data }))
  }, [])

  const value: ClinicContextType = {
    clinic, patients, sessions, appointments, payments, waitingList, exercises, templates,
    isAuthenticated, currentUser,
    login, logout,
    addPatient, updatePatient, deletePatient, getPatient, searchPatients,
    addSession, updateSession, deleteSession, getPatientSessions,
    addAppointment, updateAppointment, deleteAppointment, getAppointmentsByDate,
    addPayment, updatePayment, deletePayment, getPatientPayments,
    addToWaitingList, updateWaitingListEntry, removeFromWaitingList,
    addExercise, updateExercise, deleteExercise,
    updateClinic,
  }

  return <ClinicContext.Provider value={value}>{children}</ClinicContext.Provider>
}

export function useClinic() {
  const context = useContext(ClinicContext)
  if (!context) throw new Error("useClinic must be used within ClinicProvider")
  return context
}
