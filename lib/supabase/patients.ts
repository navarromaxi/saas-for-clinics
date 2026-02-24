import type { Attachment, Patient } from "@/lib/types"
import { getSupabaseClient } from "./client"

type PatientRow = {
  id: string
  clinic_id: string
  cedula: string
  first_name: string
  last_name: string
  email: string
  phone: string
  date_of_birth: string
  gender: Patient["gender"]
  address: string
  occupation: string
  emergency_contact_name: string
  emergency_contact_phone: string
  emergency_contact_relationship: string
  medical_history: string
  allergies: string
  current_medications: string
  diagnosis: string
  referred_by: string
  notes: string
  status: Patient["status"]
  created_at: string
  updated_at: string
}

type PatientDocumentRow = {
  id: string
  clinic_id: string
  patient_id: string
  name: string
  type: Attachment["type"]
  url: string
  uploaded_at: string
}

function mapDocumentRow(row: PatientDocumentRow): Attachment {
  return {
    id: row.id,
    name: row.name,
    type: row.type,
    url: row.url,
    uploadedAt: row.uploaded_at,
  }
}

function mapPatientRow(row: PatientRow, documents: PatientDocumentRow[]): Patient {
  return {
    id: row.id,
    clinicId: row.clinic_id,
    cedula: row.cedula,
    firstName: row.first_name,
    lastName: row.last_name,
    email: row.email,
    phone: row.phone,
    dateOfBirth: row.date_of_birth,
    gender: row.gender,
    address: row.address,
    occupation: row.occupation,
    emergencyContact: {
      name: row.emergency_contact_name,
      phone: row.emergency_contact_phone,
      relationship: row.emergency_contact_relationship,
    },
    medicalHistory: row.medical_history,
    allergies: row.allergies,
    currentMedications: row.current_medications,
    diagnosis: row.diagnosis,
    referredBy: row.referred_by,
    notes: row.notes,
    attachments: documents.map(mapDocumentRow),
    createdAt: row.created_at.slice(0, 10),
    updatedAt: row.updated_at.slice(0, 10),
    status: row.status,
  }
}

function mapPatientToInsert(
  patient: Omit<Patient, "id" | "clinicId" | "createdAt" | "updatedAt">,
  clinicId: string,
) {
  return {
    clinic_id: clinicId,
    cedula: patient.cedula,
    first_name: patient.firstName,
    last_name: patient.lastName,
    email: patient.email,
    phone: patient.phone,
    date_of_birth: patient.dateOfBirth,
    gender: patient.gender,
    address: patient.address,
    occupation: patient.occupation,
    emergency_contact_name: patient.emergencyContact.name,
    emergency_contact_phone: patient.emergencyContact.phone,
    emergency_contact_relationship: patient.emergencyContact.relationship,
    medical_history: patient.medicalHistory,
    allergies: patient.allergies,
    current_medications: patient.currentMedications,
    diagnosis: patient.diagnosis,
    referred_by: patient.referredBy,
    notes: patient.notes,
    status: patient.status,
  }
}

async function replacePatientDocuments(clinicId: string, patientId: string, attachments: Attachment[] | undefined) {
  const supabase = getSupabaseClient() as any

  const { error: deleteError } = await supabase
    .from("patient_documents")
    .delete()
    .eq("clinic_id", clinicId)
    .eq("patient_id", patientId)

  if (deleteError) throw deleteError

  if (!attachments || attachments.length === 0) return

  const payload = attachments.map((att) => ({
    clinic_id: clinicId,
    patient_id: patientId,
    name: att.name,
    type: att.type,
    url: att.url,
    uploaded_at: att.uploadedAt || new Date().toISOString().slice(0, 10),
  }))

  const { error: insertError } = await supabase.from("patient_documents").insert(payload)
  if (insertError) throw insertError
}

export async function fetchPatientsFromSupabase(clinicId: string): Promise<Patient[]> {
  const supabase = getSupabaseClient() as any

  const { data, error } = await supabase
    .from("patients")
    .select("*, patient_documents(*)")
    .eq("clinic_id", clinicId)
    .order("created_at", { ascending: false })

  if (error) throw error

  return (data ?? []).map((row: any) =>
    mapPatientRow(
      row as PatientRow,
      ((row as { patient_documents?: PatientDocumentRow[] }).patient_documents ?? []),
    ),
  )
}

export async function createPatientInSupabase(
  clinicId: string,
  patient: Omit<Patient, "id" | "clinicId" | "createdAt" | "updatedAt">,
): Promise<Patient> {
  const supabase = getSupabaseClient() as any

  const { data, error } = await supabase
    .from("patients")
    .insert(mapPatientToInsert(patient, clinicId))
    .select("*")
    .single()

  if (error || !data) throw error ?? new Error("No se pudo crear paciente")

  await replacePatientDocuments(clinicId, data.id, patient.attachments)

  const documents = patient.attachments ?? []
  return {
    ...mapPatientRow(data as PatientRow, []),
    attachments: documents,
  }
}

export async function updatePatientInSupabase(id: string, data: Partial<Patient>): Promise<void> {
  const supabase = getSupabaseClient() as any

  const payload: Record<string, unknown> = {}
  if (data.cedula !== undefined) payload.cedula = data.cedula
  if (data.firstName !== undefined) payload.first_name = data.firstName
  if (data.lastName !== undefined) payload.last_name = data.lastName
  if (data.email !== undefined) payload.email = data.email
  if (data.phone !== undefined) payload.phone = data.phone
  if (data.dateOfBirth !== undefined) payload.date_of_birth = data.dateOfBirth
  if (data.gender !== undefined) payload.gender = data.gender
  if (data.address !== undefined) payload.address = data.address
  if (data.occupation !== undefined) payload.occupation = data.occupation
  if (data.medicalHistory !== undefined) payload.medical_history = data.medicalHistory
  if (data.allergies !== undefined) payload.allergies = data.allergies
  if (data.currentMedications !== undefined) payload.current_medications = data.currentMedications
  if (data.diagnosis !== undefined) payload.diagnosis = data.diagnosis
  if (data.referredBy !== undefined) payload.referred_by = data.referredBy
  if (data.notes !== undefined) payload.notes = data.notes
  if (data.status !== undefined) payload.status = data.status
  if (data.emergencyContact !== undefined) {
    payload.emergency_contact_name = data.emergencyContact.name
    payload.emergency_contact_phone = data.emergencyContact.phone
    payload.emergency_contact_relationship = data.emergencyContact.relationship
  }

  if (Object.keys(payload).length > 0) {
    const { error } = await supabase.from("patients").update(payload).eq("id", id)
    if (error) throw error
  }

  if (data.attachments !== undefined) {
    const clinicId = data.clinicId
    if (!clinicId) {
      throw new Error("clinicId es requerido para actualizar documentos de paciente")
    }
    await replacePatientDocuments(clinicId, id, data.attachments)
  }
}

export async function deletePatientInSupabase(id: string): Promise<void> {
  const supabase = getSupabaseClient() as any
  const { error } = await supabase.from("patients").delete().eq("id", id)
  if (error) throw error
}
