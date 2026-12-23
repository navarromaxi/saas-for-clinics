import { NextRequest, NextResponse } from "next/server"
import { z } from "zod"
import { getServerSupabaseClient, getServiceRoleSupabaseClient } from "@/lib/supabase/server"

export class AdminError extends Error { constructor(message: string, public status = 400) { super(message) } }
export async function initializeClinicQrSettings(db: ReturnType<typeof getServiceRoleSupabaseClient>, clinicId: string) {
  const planIds: string[] = []
  for (let offset = 0; ; offset += 1000) {
    const { data, error } = await db.from("billing_plans").select("id,plan_type,session_count")
      .eq("clinic_id", clinicId).eq("is_active", true).order("id").range(offset, offset + 999)
    if (error) throw error
    for (const plan of data ?? []) {
      if (plan.plan_type !== "cuponera" || (plan.session_count ?? 0) >= 2) planIds.push(plan.id)
    }
    if ((data?.length ?? 0) < 1000) break
  }
  const { error } = await db.from("clinic_admin_settings").upsert({
    clinic_id: clinicId,
    enrollment_enabled: true,
    payments_enabled: true,
    plan_ids: planIds,
    transfer_instructions: "",
    templates: {},
  }, { onConflict: "clinic_id", ignoreDuplicates: true })
  if (error) throw error
  // Another administrator may have saved preferences while defaults were being prepared.
  const saved = await db.from("clinic_admin_settings").select("*").eq("clinic_id", clinicId).single()
  if (saved.error) throw saved.error
  return saved.data
}
export function adminFailure(error: unknown) {
  if (error instanceof AdminError) return NextResponse.json({ error: error.message }, { status: error.status })
  if (error instanceof z.ZodError) return NextResponse.json({ error: error.issues[0]?.message ?? "Datos inválidos" }, { status: 400 })
  // Do not expose database/schema details or patient information through public errors.
  return NextResponse.json({ error: "No se pudo completar la operación. Revisá la instalación y volvé a intentar." }, { status: 500 })
}
export async function requireClinicAdmin(request: NextRequest, clinicId: string) {
  z.string().uuid().parse(clinicId)
  const token = request.headers.get("authorization")?.match(/^Bearer (.+)$/i)?.[1]
  if (!token) throw new AdminError("Iniciá sesión para continuar", 401)
  const { data, error } = await getServerSupabaseClient().auth.getUser(token)
  if (error || !data.user) throw new AdminError("La sesión no es válida", 401)
  const db = getServiceRoleSupabaseClient()
  const [membership, profile] = await Promise.all([
    db.from("clinic_memberships").select("clinic_id").eq("clinic_id", clinicId).eq("user_id", data.user.id).maybeSingle(),
    db.from("profiles").select("is_active").eq("user_id", data.user.id).maybeSingle(),
  ])
  if (membership.error || profile.error || !membership.data || profile.data?.is_active !== true) throw new AdminError("No tenés acceso a esta clínica", 403)
  return { db, userId: data.user.id }
}
export async function boundedBody(request: NextRequest, maxBytes: number) {
  if (!request.body) throw new AdminError("Faltan los datos")
  const reader = request.body.getReader()
  const chunks: Uint8Array[] = []
  let total = 0
  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      total += value.length
      if (total > maxBytes) { await reader.cancel(); throw new AdminError("El archivo es demasiado grande", 413) }
      chunks.push(value)
    }
  } finally { reader.releaseLock() }
  return Buffer.concat(chunks)
}
export const qrPayloadSchema = z.object({
  id: z.string().uuid(), kind: z.enum(["enrollment", "payment"]),
  branchId: z.string().uuid(), planId: z.string().uuid(), expectedAmount: z.number().positive().max(9999999999),
  document: z.string().trim().min(4).max(30), firstName: z.string().trim().min(1).max(100), lastName: z.string().trim().min(1).max(100),
  phone: z.string().trim().min(7).max(30), email: z.union([z.string().email().max(200), z.literal("")]),
  dateOfBirth: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).or(z.literal("")), gender: z.enum(["masculino", "femenino", "otro"]),
  method: z.enum(["efectivo", "transferencia", "tarjeta"]), cardType: z.enum(["debito", "credito"]).or(z.literal("")), cardBrand: z.string().max(40),
  website: z.literal(""),
}).strict().superRefine((value, ctx) => {
  if (value.kind === "enrollment" && !value.dateOfBirth) ctx.addIssue({ code: "custom", message: "Ingresá tu fecha de nacimiento" })
  if (value.dateOfBirth && (Number.isNaN(Date.parse(value.dateOfBirth)) || new Date(value.dateOfBirth).toISOString().slice(0, 10) !== value.dateOfBirth || value.dateOfBirth > new Date().toISOString().slice(0, 10))) ctx.addIssue({ code: "custom", message: "Fecha de nacimiento inválida" })
  if (value.method === "tarjeta" && (!value.cardType || !value.cardBrand.trim())) ctx.addIssue({ code: "custom", message: "Indicá tipo y marca de tarjeta" })
})
export function receiptType(bytes: Uint8Array) {
  const b = Buffer.from(bytes)
  if (b.subarray(0, 5).toString() === "%PDF-") return { mime: "application/pdf", ext: "pdf" }
  if (b.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10]))) return { mime: "image/png", ext: "png" }
  if (b[0] === 255 && b[1] === 216 && b[2] === 255) return { mime: "image/jpeg", ext: "jpg" }
  if (b.subarray(0,4).toString() === "RIFF" && b.subarray(8,12).toString() === "WEBP") return { mime: "image/webp", ext: "webp" }
  throw new AdminError("El comprobante debe ser JPG, PNG, WebP o PDF")
}
