const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const ts = require('typescript')
const { PGlite } = require('@electric-sql/pglite')
const source = fs.readFileSync(path.join(__dirname, '../lib/clinic-administration.ts'), 'utf8')
const output = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText
const context = { exports: {}, Intl, Date, Set }
vm.runInNewContext(output, context)
const { buildClinicAlerts, whatsappPhone, renderAlert, clinicDate } = context.exports

function loadServerHelper({ membership = true, active = true, validToken = true } = {}) {
  const helper = fs.readFileSync(path.join(__dirname, '../lib/clinic-administration-server.ts'), 'utf8')
  const code = ts.transpileModule(helper, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText
  const db = { from(table) { const query = { select() { return query }, eq() { return query }, async maybeSingle() { return { error: null, data: table === 'profiles' ? { is_active: active } : membership ? { clinic_id: 'clinic' } : null } } }; return query } }
  const scope = { exports: {}, Buffer, Date, Error, Uint8Array, require(name) {
    if (name === 'zod') return require('zod')
    if (name === 'next/server') return { NextResponse: { json: (body, options) => ({ body, ...options }) } }
    if (name === '@/lib/supabase/server') return { getServiceRoleSupabaseClient: () => db, getServerSupabaseClient: () => ({ auth: { getUser: async () => ({ error: validToken ? null : new Error('invalid'), data: { user: validToken ? { id: 'user' } : null } }) } }) }
    throw new Error(`Unexpected import ${name}`)
  } }
  vm.runInNewContext(code, scope)
  return scope.exports
}
test('server access rejects missing sessions, foreign memberships and suspended users', async () => {
  const clinic = '11111111-1111-4111-8111-111111111111'
  const request = new Request('http://localhost', { headers: { authorization: 'Bearer example' } })
  await assert.rejects(loadServerHelper().requireClinicAdmin(new Request('http://localhost'), clinic), e => e.status === 401)
  await assert.rejects(loadServerHelper({ validToken: false }).requireClinicAdmin(request, clinic), e => e.status === 401)
  await assert.rejects(loadServerHelper({ membership: false }).requireClinicAdmin(request, clinic), e => e.status === 403)
  await assert.rejects(loadServerHelper({ active: false }).requireClinicAdmin(request, clinic), e => e.status === 403)
  assert.equal((await loadServerHelper().requireClinicAdmin(request, clinic)).userId, 'user')
})
test('initial QR defaults are usable and never overwrite saved clinic preferences', async () => {
  const { initializeClinicQrSettings } = loadServerHelper()
  let saved = null
  const filters = []
  const db = { from(table) {
    const query = {
      select() { return query },
      eq(column, value) { filters.push([table, column, value]); return query },
      order() { return query },
      async range() { return { data: [{ id: 'single', plan_type: 'sesion_individual' }, { id: 'package', plan_type: 'cuponera', session_count: 10 }, { id: 'invalid', plan_type: 'cuponera', session_count: 1 }], error: null } },
      async upsert(value, options) { assert.equal(options.onConflict, 'clinic_id'); assert.equal(options.ignoreDuplicates, true); if (!saved) saved = value; return { error: null } },
      async single() { return { data: saved, error: null } },
    }
    return query
  } }
  const defaults = await initializeClinicQrSettings(db, 'clinic-a')
  assert.equal(defaults.enrollment_enabled, true)
  assert.equal(defaults.payments_enabled, true)
  assert.equal(defaults.transfer_instructions, '')
  assert.deepEqual(Array.from(defaults.plan_ids), ['single', 'package'])
  assert.ok(filters.some(([table, column, value]) => table === 'billing_plans' && column === 'clinic_id' && value === 'clinic-a'))
  assert.ok(filters.some(([table, column, value]) => table === 'billing_plans' && column === 'is_active' && value === true))
  saved = { ...defaults, enrollment_enabled: false, payments_enabled: false, transfer_instructions: 'Datos de la clínica', plan_ids: ['single'] }
  const preserved = await initializeClinicQrSettings(db, 'clinic-a')
  assert.equal(preserved.enrollment_enabled, false)
  assert.equal(preserved.payments_enabled, false)
  assert.equal(preserved.transfer_instructions, 'Datos de la clínica')
  assert.deepEqual(preserved.plan_ids, ['single'])
})
test('uploads are bounded and validated by signature, and malformed birth dates fail', async () => {
  const { boundedBody, receiptType, qrPayloadSchema } = loadServerHelper()
  assert.equal(receiptType(Buffer.from('%PDF-1.4')).mime, 'application/pdf')
  assert.throws(() => receiptType(Buffer.from('<script>invalid image</script>')), /JPG/)
  await assert.rejects(boundedBody(new Request('http://localhost', { method: 'POST', body: '12345' }), 4), e => e.status === 413)
  assert.equal((await boundedBody(new Request('http://localhost', { method: 'POST', body: '123' }), 4)).toString(), '123')
  const id = '11111111-1111-4111-8111-111111111111'
  const payload = { id, branchId: id, planId: id, kind: 'enrollment', expectedAmount: 100, document: '12345678', firstName: 'Ana', lastName: 'Pérez', phone: '099123456', email: '', dateOfBirth: '2020-02-31', gender: 'otro', method: 'efectivo', cardType: '', cardBrand: '', website: '' }
  assert.equal(qrPayloadSchema.safeParse(payload).success, false)
  assert.equal(qrPayloadSchema.safeParse({ ...payload, dateOfBirth: '1990-01-01' }).success, true)
})

test('alerts use total remaining sessions across packages and reset on a new purchase', () => {
  const patients = [{ id: 'p', firstName: 'Ana', lastName: 'Pérez', phone: '099123456', status: 'activo' }]
  const old = { id: 'old', patientId: 'p', paymentKind: 'cuponera', status: 'pagado', packageSessionsTotal: 4, linkedSessionIds: ['a', 'b', 'c'] }
  const first = buildClinicAlerts(patients, [old], [], 'Clínica', '2026-12-22')
  assert.equal(first[0].values.sesiones, '1')
  const next = { ...old, id: 'new', packageSessionsTotal: 10, linkedSessionIds: [] }
  assert.equal(buildClinicAlerts(patients, [old, next], [], 'Clínica', '2026-12-22').length, 0)
  next.linkedSessionIds = Array.from({ length: 10 }, (_, i) => `s${i}`)
  assert.notEqual(buildClinicAlerts(patients, [old, next], [], 'Clínica', '2026-12-22')[0].key, first[0].key)
  assert.equal(old.linkedSessionIds.length, 3)
})
test('inactive patients, canceled appointments and canceled payments are not contacted', () => {
  const p = { id: 'p', firstName: 'Ana', phone: '', status: 'activo' }
  const payments = [{ id: 'x', patientId: 'p', status: 'anulado', amount: 50 }]
  const appointments = [{ id: 'a', patientId: 'p', status: 'cancelado', date: '2026-12-22', startTime: '10:00' }]
  assert.equal(buildClinicAlerts([p], payments, appointments, 'C', '2026-12-22').length, 0)
  appointments[0].status = 'programado'
  assert.equal(buildClinicAlerts([p], payments, appointments, 'C', '2026-12-22').length, 1)
  p.status = 'alta'
  assert.equal(buildClinicAlerts([p], payments, appointments, 'C', '2026-12-22').length, 0)
})
test('Uruguay phones, message variables and local dates', () => {
  assert.equal(whatsappPhone('099 123 456'), '59899123456')
  assert.equal(whatsappPhone('+54 9 11 1234 5678'), '5491112345678')
  assert.equal(whatsappPhone('123'), null)
  assert.equal(renderAlert('Hola {nombre} de {clinica}', { nombre: 'Ana', clinica: 'Fisio' }), 'Hola Ana de Fisio')
  assert.equal(clinicDate(new Date('2026-12-23T01:00:00Z')), '2026-12-22')
})

test('QR SQL: isolation, approval, duplicate retries, renewal history and rollback', async () => {
  const db = new PGlite()
  try {
    // Synthetic fixture mirrors the columns consumed by the application's repositories.
    await db.exec(`
      create role anon; create role authenticated; create role service_role;
      create schema storage;
      create table storage.buckets(id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
      create table clinics(id uuid primary key);
      create table profiles(user_id uuid primary key, is_active boolean);
      create table clinic_memberships(clinic_id uuid, user_id uuid);
      create table clinic_branches(id uuid primary key, clinic_id uuid, is_active boolean);
      create table billing_plans(id uuid primary key, clinic_id uuid, name text, plan_type text, price numeric, session_count integer, is_active boolean);
      create table patients(id uuid primary key default gen_random_uuid(), clinic_id uuid, cedula text, first_name text, last_name text, email text, phone text, date_of_birth date, gender text, address text, occupation text, emergency_contact_name text, emergency_contact_phone text, emergency_contact_relationship text, medical_history text, allergies text, current_medications text, diagnosis text, referred_by text, notes text, status text);
      create table payments(id uuid primary key default gen_random_uuid(), clinic_id uuid, branch_id uuid, patient_id uuid references patients(id), payment_kind text, account_name text, package_sessions_total integer check(package_sessions_total >= 2), linked_session_ids jsonb, amount numeric, method text, card_type text, card_brand text, status text, date date, description text);
    `)
    await db.exec(fs.readFileSync(path.join(__dirname, '../supabase/migrations/20261222_clinic_administration.sql'), 'utf8'))
    const clinic = '11111111-1111-4111-8111-111111111111'
    const other = '22222222-2222-4222-8222-222222222222'
    const branch = '33333333-3333-4333-8333-333333333333'
    const plan = '44444444-4444-4444-8444-444444444444'
    const user = '55555555-5555-4555-8555-555555555555'
    await db.query('insert into clinics values ($1),($2)', [clinic, other])
    await db.query('insert into profiles values ($1,true)', [user])
    await db.query('insert into clinic_memberships values ($1,$2)', [clinic, user])
    await db.query('insert into clinic_branches values ($1,$2,true)', [branch, clinic])
    await db.query("insert into billing_plans values ($1,$2,'Cuponera 10','cuponera',2000,10,true)", [plan, clinic])
    await db.query('insert into clinic_admin_settings(clinic_id,enrollment_enabled,payments_enabled,plan_ids) values ($1,true,true,array[$2]::uuid[])', [clinic, plan])
    const payload = { id: '66666666-6666-4666-8666-666666666666', kind: 'enrollment', branchId: branch, planId: plan, expectedAmount: 2000, document: '1.234.567-8', firstName: 'Ana', lastName: 'Pérez', phone: '099123456', email: '', dateOfBirth: '1990-01-01', gender: 'femenino', method: 'efectivo', cardType: '', cardBrand: '' }
    const submit = (p, c = clinic, receipt = null) => db.query('select submit_clinic_qr_request($1,$2::jsonb,$3)', [c, JSON.stringify(p), receipt])
    const review = (id, c = clinic, approve = true, note = '') => db.query("select review_clinic_qr_request($1,$2,$3,$4,current_date,$5) as payment", [c, id, user, approve, note])
    await assert.rejects(submit(payload, other), /habilitado/)
    await assert.rejects(submit({ ...payload, expectedAmount: 1 }), /precio cambió/)
    await assert.rejects(submit({ ...payload, method: 'transferencia' }), /check constraint/)
    await submit(payload)
    await submit(payload)
    assert.equal((await db.query('select count(*) as n from clinic_qr_requests')).rows[0].n, 1)
    await assert.rejects(submit({ ...payload, firstName: 'Otra' }), /Identificador/)
    await assert.rejects(review(payload.id, other), /Sin acceso/)
    const approved = await review(payload.id)
    const repeated = await review(payload.id)
    assert.equal(approved.rows[0].payment, repeated.rows[0].payment)
    assert.equal((await db.query('select count(*) as n from patients')).rows[0].n, 1)
    assert.equal((await db.query('select count(*) as n from payments')).rows[0].n, 1)
    const original = (await db.query('select * from payments')).rows[0]
    await db.query("update payments set linked_session_ids = '[\"session-1\"]'::jsonb where id=$1", [original.id])
    const renewal = { ...payload, id: '77777777-7777-4777-8777-777777777777', kind: 'payment' }
    await submit(renewal)
    await review(renewal.id)
    assert.equal((await db.query('select count(*) as n from patients')).rows[0].n, 1)
    assert.equal((await db.query('select count(*) as n from payments')).rows[0].n, 2)
    assert.deepEqual((await db.query('select linked_session_ids from payments where id=$1', [original.id])).rows[0].linked_session_ids, ['session-1'])
    const duplicate = { ...payload, id: '88888888-8888-4888-8888-888888888888' }
    await submit(duplicate)
    await assert.rejects(review(duplicate.id), /Ya existe un paciente/)
    await review(duplicate.id, clinic, false, 'Paciente ya registrado')
    assert.equal((await db.query('select count(*) as n from payments')).rows[0].n, 2)
    const fresh = { ...payload, id: '99999999-9999-4999-8999-999999999999', document: '87654321' }
    await submit(fresh)
    await db.exec("create function fail_payment() returns trigger language plpgsql as $$ begin raise exception 'forced payment failure'; end $$; create trigger fail_payment before insert on payments for each row execute function fail_payment();")
    await assert.rejects(review(fresh.id), /forced payment failure/)
    assert.equal((await db.query('select count(*) as n from patients')).rows[0].n, 1)
    assert.equal((await db.query('select status from clinic_qr_requests where id=$1', [fresh.id])).rows[0].status, 'pending')
    await db.exec('drop trigger fail_payment on payments;')
    await db.query('update profiles set is_active=false where user_id=$1', [user])
    await assert.rejects(review(fresh.id), /Sin acceso/)
    await db.exec('set role anon')
    await assert.rejects(db.query('select * from clinic_qr_requests'), /permission denied/)
    await assert.rejects(submit(fresh), /permission denied/)
    await db.exec('reset role; set role authenticated')
    await assert.rejects(review(fresh.id), /permission denied/)
    await db.exec('reset role')
  } finally { await db.close() }
})
