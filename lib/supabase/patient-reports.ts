import type { Attachment, PatientReport } from "@/lib/types"
import { getSupabaseClient } from "./client"
import { deleteDocumentFromStorage, getSignedDocumentUrl, isStoragePath } from "./storage"

type PatientReportRow = {
  id: string
  clinic_id: string
  patient_id: string
  date: string
  diagnosis: string
  additional_details: string
  created_at: string
}

type PatientReportDocumentRow = {
  id: string
  clinic_id: string
  patient_report_id: string
  name: string
  type: Attachment["type"]
  url: string
  uploaded_at: string
}

async function mapDocumentRow(row: PatientReportDocumentRow): Promise<Attachment> {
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

function mapReportRow(row: PatientReportRow, attachments: Attachment[]): PatientReport {
  return {
    id: row.id,
    clinicId: row.clinic_id,
    patientId: row.patient_id,
    date: row.date,
    diagnosis: row.diagnosis,
    additionalDetails: row.additional_details,
    attachments,
    createdAt: row.created_at.slice(0, 10),
  }
}

async function replacePatientReportDocuments(clinicId: string, reportId: string, attachments: Attachment[]) {
  const supabase = getSupabaseClient() as any
  const { data: existingDocuments, error: existingError } = await supabase
    .from("patient_report_documents")
    .select("url")
    .eq("clinic_id", clinicId)
    .eq("patient_report_id", reportId)

  if (existingError) throw existingError

  const nextStoragePaths = new Set(
    attachments
      .map((att) => att.storagePath || (isStoragePath(att.url) ? att.url : null))
      .filter((value): value is string => Boolean(value)),
  )

  const { error: deleteError } = await supabase
    .from("patient_report_documents")
    .delete()
    .eq("clinic_id", clinicId)
    .eq("patient_report_id", reportId)

  if (deleteError) throw deleteError

  if (attachments.length > 0) {
    const payload = attachments.map((att) => ({
      clinic_id: clinicId,
      patient_report_id: reportId,
      name: att.name,
      type: att.type,
      url: att.storagePath ?? att.url,
      uploaded_at: att.uploadedAt || new Date().toISOString().slice(0, 10),
    }))

    const { error: insertError } = await supabase.from("patient_report_documents").insert(payload)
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
        console.error("No se pudo eliminar adjunto de informe en Storage", error)
      }
    }),
  )
}

export async function fetchPatientReportsFromSupabase(clinicId: string): Promise<PatientReport[]> {
  const supabase = getSupabaseClient() as any
  const { data, error } = await supabase
    .from("patient_reports")
    .select("*, patient_report_documents(*)")
    .eq("clinic_id", clinicId)
    .order("date", { ascending: false })

  if (error) {
    const code = String(error.code ?? "")
    const message = String(error.message ?? "").toLowerCase()
    if (code === "42P01" || code === "PGRST205" || message.includes("could not find the table")) {
      return []
    }
    throw error
  }

  return Promise.all(
    (data ?? []).map(async (row: any) => {
      const rawDocuments = ((row as { patient_report_documents?: PatientReportDocumentRow[] }).patient_report_documents ?? [])
      const attachments = await Promise.all(rawDocuments.map(mapDocumentRow))
      return mapReportRow(row as PatientReportRow, attachments)
    }),
  )
}

export async function createPatientReportInSupabase(
  clinicId: string,
  report: Omit<PatientReport, "id" | "clinicId" | "createdAt">,
): Promise<PatientReport> {
  const supabase = getSupabaseClient() as any
  const payload = {
    clinic_id: clinicId,
    patient_id: report.patientId,
    date: report.date,
    diagnosis: report.diagnosis,
    additional_details: report.additionalDetails,
  }

  const { data, error } = await supabase
    .from("patient_reports")
    .insert(payload)
    .select("*")
    .single()

  if (error || !data) throw error ?? new Error("No se pudo crear informe del paciente")

  await replacePatientReportDocuments(clinicId, data.id, report.attachments ?? [])

  return {
    ...mapReportRow(data as PatientReportRow, []),
    attachments: report.attachments ?? [],
  }
}
