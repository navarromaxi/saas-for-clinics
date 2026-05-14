import type { Attachment, Patient } from "@/lib/types"
import { getSupabaseClient } from "./client"
import type { DentalTreatmentRecord } from "@/lib/types"
import { deleteDocumentFromStorage, getSignedDocumentUrl, isStoragePath } from "./storage"
import type { DentalToothRecord } from "@/lib/types"
import { normalizeDentalOdontogram } from "@/lib/dental-odontogram"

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
  contraindications: string | null
  current_medications: string
  diagnosis: string
  referred_by: string
  notes: string
  dental_chief_complaint?: string | null
  dental_last_visit_date?: string | null
  dental_hygiene_level?: Patient["dentalHygieneLevel"] | null
  dental_odontogram?: DentalToothRecord[] | null
  dental_treatments?: DentalTreatmentRecord[] | null
  dental_odontogram_summary?: string | null
  dental_treatment_plan?: string | null
  dental_observations?: string | null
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

export type FetchPatientsPageOptions = {
  clinicId: string
  from: number
  to: number
  search?: string
  status?: Patient["status"] | "todos"
}

export type FetchPatientsPageResult = {
  patients: Patient[]
  total: number
}

async function mapDocumentRow(row: PatientDocumentRow): Promise<Attachment> {
  const storagePath = isStoragePath(row.url) ? row.url : undefined
  const resolvedUrl = storagePath ? await getSignedDocumentUrl(storagePath) : row.url

  return {
    id: row.id,
    name: row.name,
    type: row.type,
    url: resolvedUrl,
    storagePath,
    uploadedAt: row.uploaded_at,
  }
}

function mapPatientRow(row: PatientRow, documents: Attachment[] = []): Patient {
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
    contraindications: row.contraindications ?? "",
    currentMedications: row.current_medications,
    diagnosis: row.diagnosis,
    referredBy: row.referred_by,
    notes: row.notes,
    dentalChiefComplaint: row.dental_chief_complaint ?? "",
    dentalLastVisitDate: row.dental_last_visit_date ?? "",
    dentalHygieneLevel: row.dental_hygiene_level ?? undefined,
    dentalOdontogram: normalizeDentalOdontogram(Array.isArray(row.dental_odontogram) ? row.dental_odontogram : []),
    dentalTreatments: Array.isArray(row.dental_treatments) ? row.dental_treatments : [],
    dentalOdontogramSummary: row.dental_odontogram_summary ?? "",
    dentalTreatmentPlan: row.dental_treatment_plan ?? "",
    dentalObservations: row.dental_observations ?? "",
    attachments: documents,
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
    contraindications: patient.contraindications,
    current_medications: patient.currentMedications,
    diagnosis: patient.diagnosis,
    referred_by: patient.referredBy,
    notes: patient.notes,
    dental_chief_complaint: patient.dentalChiefComplaint?.trim() || null,
    dental_last_visit_date: patient.dentalLastVisitDate?.trim() || null,
    dental_hygiene_level: patient.dentalHygieneLevel ?? null,
    dental_odontogram: patient.dentalOdontogram?.length ? normalizeDentalOdontogram(patient.dentalOdontogram) : null,
    dental_treatments: patient.dentalTreatments?.length ? patient.dentalTreatments : null,
    dental_odontogram_summary: patient.dentalOdontogramSummary?.trim() || null,
    dental_treatment_plan: patient.dentalTreatmentPlan?.trim() || null,
    dental_observations: patient.dentalObservations?.trim() || null,
    status: patient.status,
  }
}

function stripUnsupportedDentalFields(payload: Record<string, unknown>) {
  delete payload.dental_chief_complaint
  delete payload.dental_last_visit_date
  delete payload.dental_hygiene_level
  delete payload.dental_odontogram
  delete payload.dental_treatments
  delete payload.dental_odontogram_summary
  delete payload.dental_treatment_plan
  delete payload.dental_observations
}

async function replacePatientDocuments(clinicId: string, patientId: string, attachments: Attachment[] | undefined) {
  const supabase = getSupabaseClient() as any
  const { data: existingDocuments, error: existingError } = await supabase
    .from("patient_documents")
    .select("url")
    .eq("clinic_id", clinicId)
    .eq("patient_id", patientId)

  if (existingError) throw existingError

  const nextStoragePaths = new Set(
    (attachments ?? [])
      .map((att) => att.storagePath || (isStoragePath(att.url) ? att.url : null))
      .filter((value): value is string => Boolean(value)),
  )

  const { error: deleteError } = await supabase
    .from("patient_documents")
    .delete()
    .eq("clinic_id", clinicId)
    .eq("patient_id", patientId)

  if (deleteError) throw deleteError

  if (attachments && attachments.length > 0) {
    const payload = attachments.map((att) => ({
      clinic_id: clinicId,
      patient_id: patientId,
      name: att.name,
      type: att.type,
      url: att.storagePath ?? att.url,
      uploaded_at: att.uploadedAt || new Date().toISOString().slice(0, 10),
    }))

    const { error: insertError } = await supabase.from("patient_documents").insert(payload)
    if (insertError) throw insertError
  }

  const removedPaths = (existingDocuments ?? [])
    .map((doc: { url: string }) => doc.url)
    .filter((path: string) => isStoragePath(path) && !nextStoragePaths.has(path))

  await Promise.all(
    removedPaths.map(async (path: string) => {
      try {
        await deleteDocumentFromStorage(path)
      } catch (error) {
        console.error("No se pudo eliminar archivo de Storage", error)
      }
    }),
  )
}

export async function fetchPatientsFromSupabase(clinicId: string): Promise<Patient[]> {
  const supabase = getSupabaseClient() as any

  const { data, error } = await supabase
    .from("patients")
    .select("*")
    .eq("clinic_id", clinicId)
    .order("created_at", { ascending: false })

  if (error) throw error

  return (data ?? []).map((row: PatientRow) => mapPatientRow(row))
}

export async function fetchPatientsPageFromSupabase({
  clinicId,
  from,
  to,
  search,
  status = "todos",
}: FetchPatientsPageOptions): Promise<FetchPatientsPageResult> {
  const supabase = getSupabaseClient() as any

  let query = supabase
    .from("patients")
    .select("*", { count: "exact" })
    .eq("clinic_id", clinicId)

  if (status !== "todos") {
    query = query.eq("status", status)
  }

  const normalizedSearch = (search ?? "").trim()
  if (normalizedSearch) {
    const escapedSearch = normalizedSearch.replaceAll(",", "\\,")
    query = query.or(
      `cedula.ilike.%${escapedSearch}%,first_name.ilike.%${escapedSearch}%,last_name.ilike.%${escapedSearch}%`,
    )
  }

  const { data, error, count } = await query
    .order("created_at", { ascending: false })
    .range(from, to)

  if (error) throw error

  return {
    patients: (data ?? []).map((row: PatientRow) => mapPatientRow(row)),
    total: count ?? data?.length ?? 0,
  }
}

export async function fetchPatientByIdFromSupabase(clinicId: string, patientId: string): Promise<Patient> {
  const supabase = getSupabaseClient() as any

  const { data, error } = await supabase
    .from("patients")
    .select("*, patient_documents(*)")
    .eq("clinic_id", clinicId)
    .eq("id", patientId)
    .single()

  if (error || !data) throw error ?? new Error("No se pudo cargar el paciente")

  const rawDocuments = ((data as { patient_documents?: PatientDocumentRow[] }).patient_documents ?? [])
  const attachments = await Promise.all(rawDocuments.map(mapDocumentRow))

  return mapPatientRow(data as PatientRow, attachments)
}

export async function createPatientInSupabase(
  clinicId: string,
  patient: Omit<Patient, "id" | "clinicId" | "createdAt" | "updatedAt">,
): Promise<Patient> {
  const supabase = getSupabaseClient() as any

  let { data, error } = await supabase
    .from("patients")
    .insert(mapPatientToInsert(patient, clinicId))
    .select("*")
    .single()

  if (
    error &&
    (String(error.code) === "42703" ||
      String(error.message ?? "").toLowerCase().includes("contraindications") ||
      String(error.message ?? "").toLowerCase().includes("dental_"))
  ) {
    const fallbackPayload = mapPatientToInsert(patient, clinicId)
    delete (fallbackPayload as any).contraindications
    stripUnsupportedDentalFields(fallbackPayload as Record<string, unknown>)
    const retry = await supabase.from("patients").insert(fallbackPayload).select("*").single()
    data = retry.data
    error = retry.error
  }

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
  if (data.contraindications !== undefined) payload.contraindications = data.contraindications
  if (data.currentMedications !== undefined) payload.current_medications = data.currentMedications
  if (data.diagnosis !== undefined) payload.diagnosis = data.diagnosis
  if (data.referredBy !== undefined) payload.referred_by = data.referredBy
  if (data.notes !== undefined) payload.notes = data.notes
  if (data.dentalChiefComplaint !== undefined) payload.dental_chief_complaint = data.dentalChiefComplaint
  if (data.dentalLastVisitDate !== undefined) payload.dental_last_visit_date = data.dentalLastVisitDate || null
  if (data.dentalHygieneLevel !== undefined) payload.dental_hygiene_level = data.dentalHygieneLevel ?? null
  if (data.dentalOdontogram !== undefined) {
    payload.dental_odontogram = data.dentalOdontogram.length ? normalizeDentalOdontogram(data.dentalOdontogram) : null
  }
  if (data.dentalTreatments !== undefined) payload.dental_treatments = data.dentalTreatments.length ? data.dentalTreatments : null
  if (data.dentalOdontogramSummary !== undefined) payload.dental_odontogram_summary = data.dentalOdontogramSummary
  if (data.dentalTreatmentPlan !== undefined) payload.dental_treatment_plan = data.dentalTreatmentPlan
  if (data.dentalObservations !== undefined) payload.dental_observations = data.dentalObservations
  if (data.status !== undefined) payload.status = data.status
  if (data.emergencyContact !== undefined) {
    payload.emergency_contact_name = data.emergencyContact.name
    payload.emergency_contact_phone = data.emergencyContact.phone
    payload.emergency_contact_relationship = data.emergencyContact.relationship
  }

  if (Object.keys(payload).length > 0) {
    let { error } = await supabase.from("patients").update(payload).eq("id", id)
    if (
      error &&
      (String(error.code) === "42703" ||
        String(error.message ?? "").toLowerCase().includes("contraindications") ||
        String(error.message ?? "").toLowerCase().includes("dental_"))
    ) {
      delete payload.contraindications
      stripUnsupportedDentalFields(payload)
      const retry = await supabase.from("patients").update(payload).eq("id", id)
      error = retry.error
    }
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
  const { data: documents, error: docsError } = await supabase
    .from("patient_documents")
    .select("url")
    .eq("patient_id", id)

  if (docsError) throw docsError

  const { error } = await supabase.from("patients").delete().eq("id", id)
  if (error) throw error

  const removablePaths = (documents ?? [])
    .map((doc: { url: string }) => doc.url)
    .filter((value: string) => isStoragePath(value))

  await Promise.all(
    removablePaths.map(async (path: string) => {
      try {
        await deleteDocumentFromStorage(path)
      } catch (storageError) {
        console.error("No se pudo eliminar archivo de Storage", storageError)
      }
    }),
  )
}
