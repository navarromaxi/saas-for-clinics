const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const ts = require('typescript')
const crypto = require('node:crypto')

const CLINIC = '11111111-1111-4111-8111-111111111111'
const OTHER = '22222222-2222-4222-8222-222222222222'
const BRANCH = '33333333-3333-4333-8333-333333333333'
const SECRET = 'synthetic-test-secret-never-used-outside-tests'

function compile(relative, imports, extra = {}) {
  const source = fs.readFileSync(path.join(__dirname, '..', relative), 'utf8')
  const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText
  const context = { exports: {}, Buffer, Date, Intl, Error, ...extra, require(name) {
    if (name in imports) return imports[name]
    throw new Error(`Unexpected import ${name}`)
  } }
  vm.runInNewContext(code, context)
  return context.exports
}
const helper = compile('lib/bot-connector.ts', { 'node:crypto': crypto })

function fixture() {
  return {
    clinic_bot_settings: [{ clinic_id: CLINIC, enabled: true, address: 'Calle 1', phone: '24000000', branch_contacts: { [BRANCH]: { address: 'Calle 2', phone: '25000000', internal: 'private' } } }],
    clinics: [{ id: CLINIC, name: 'Clínica A', subscription_plan: 'premium' }, { id: OTHER, name: 'Clínica B' }],
    clinic_branches: [
      { id: BRANCH, clinic_id: CLINIC, name: 'Centro', is_active: true, online_booking_enabled: true, schedule: { lunes: { enabled: true, start: '08:00', end: '17:00', notes: 'private' }, internal: 'private' } },
      { id: 'inactive', clinic_id: CLINIC, name: 'Inactiva', is_active: false, online_booking_enabled: true },
      { id: 'foreign', clinic_id: OTHER, name: 'Ajena', is_active: true, online_booking_enabled: true },
    ],
    billing_plans: [
      { id: 'p1', clinic_id: CLINIC, name: 'Cuponera 10', price: '2000.00', session_count: 10, is_active: true },
      { id: 'p2', clinic_id: CLINIC, name: 'Viejo', price: 100, is_active: false },
      { id: 'p3', clinic_id: OTHER, name: 'Ajeno', price: 1, is_active: true },
    ],
    clinic_admin_settings: [{ clinic_id: CLINIC, enrollment_enabled: true, payments_enabled: false }],
    patients: [
      { id: 'patient', clinic_id: CLINIC, first_name: 'Ana', last_name: 'Pérez', phone: '099 123 456', medical_history: 'HISTORY_SECRET', allergies: 'ALLERGIES_SECRET', current_medications: 'MEDICATION_SECRET', notes: 'NOTES_SECRET' },
      { id: 'other-patient', clinic_id: OTHER, first_name: 'Otro', last_name: 'Paciente', phone: '+59899123456' },
    ],
    appointments: [
      { id: 'past', clinic_id: CLINIC, patient_id: 'patient', status: 'programado', date: '2026-12-23', start_time: '21:00:00', end_time: '21:30:00' },
      { id: 'next', clinic_id: CLINIC, patient_id: 'patient', status: 'programado', date: '2026-12-23', start_time: '23:00:00', end_time: '23:30:00', notes: 'NOTES_SECRET', type: 'DIAGNOSIS_SECRET' },
      { id: 'cancelled', clinic_id: CLINIC, patient_id: 'patient', status: 'cancelado', date: '2026-12-23', start_time: '22:30:00' },
      { id: 'pending', clinic_id: CLINIC, patient_id: 'patient', status: 'pendiente_confirmacion', date: '2026-12-23', start_time: '22:40:00' },
      { id: 'other', clinic_id: OTHER, patient_id: 'patient', status: 'programado', date: '2026-12-23', start_time: '22:10:00' },
    ],
    payments: [{ id: 'debt', clinic_id: CLINIC, patient_id: 'patient', amount: 100, status: 'pendiente', description: 'PRIVATE_DESCRIPTION' }],
  }
}

function database(rows, failures = {}) {
  const calls = []
  const db = { calls, from(table) {
    const call = { table, filters: [], columns: '', orders: [], start: 0, end: Infinity }
    calls.push(call)
    const execute = (single = false) => {
      if (failures[table]) return { data: null, error: failures[table] }
      assert.ok(call.columns && call.columns !== '*', 'Queries must explicitly select their fields')
      assert.ok(call.filters.some(([op, key]) => op === 'eq' && key === (table === 'clinics' ? 'id' : 'clinic_id')), 'Every query must be clinic scoped')
      let data = (rows[table] ?? []).filter(row => call.filters.every(([op, key, value]) => op === 'eq' ? row[key] === value : op === 'gte' ? row[key] >= value : row[key] > value))
      data = data.toSorted((a, b) => { for (const key of call.orders) { if (a[key] < b[key]) return -1; if (a[key] > b[key]) return 1 } return 0 })
      data = data.slice(call.start, call.end + 1).map(row => Object.fromEntries(call.columns.split(',').map(key => [key, row[key]])))
      return { data: single ? data[0] ?? null : data, error: null }
    }
    const query = {
      select(columns) { call.columns = columns; return query },
      eq(key, value) { call.filters.push(['eq', key, value]); return query },
      gte(key, value) { call.filters.push(['gte', key, value]); return query },
      gt(key, value) { call.filters.push(['gt', key, value]); return query },
      order(key) { call.orders.push(key); return query },
      range(start, end) { call.start = start; call.end = end; return query },
      limit(size) { call.end = size - 1; return query },
      maybeSingle() { return Promise.resolve(execute(true)) },
      then(resolve, reject) { return Promise.resolve().then(() => execute()).then(resolve, reject) },
    }
    // Deliberately no insert/update/delete/upsert/rpc methods: any write fails the tests.
    return query
  } }
  return db
}

function route(db, secret = SECRET) {
  let connections = 0
  const exports = compile('app/api/integrations/bot/[clinicId]/route.ts', {
    'next/server': { NextResponse: { json: (body, options = {}) => ({ body, status: options.status ?? 200, headers: options.headers }) } },
    '@/lib/bot-connector': helper,
    '@/lib/bot-booking': { botBooking: async () => { throw new Error('not used in read tests') } },
    '@/lib/clinic-assistant-google': { syncAppointmentToGoogle: async () => '' },
    '@/lib/supabase/server': { getServiceRoleSupabaseClient: () => { connections++; return db } },
  }, { process: { env: { BOT_CONNECTOR_SECRET: secret } } })
  return { ...exports, connections: () => connections }
}
const request = (query = '', token = SECRET) => ({ headers: new Headers(token == null ? {} : { authorization: `Bearer ${token}` }), nextUrl: new URL(`https://clinic.invalid/api/integrations/bot/${CLINIC}${query}`) })
const params = (id = CLINIC) => ({ params: Promise.resolve({ clinicId: id }) })
const plain = value => JSON.parse(JSON.stringify(value))

test('secret is mandatory, exact and compared using timingSafeEqual', async () => {
  for (const header of [null, '', 'Basic anything', 'Bearer wrong', `Bearer ${SECRET}extra`, `Bearer ${SECRET.slice(0, -1)}X`]) assert.equal(helper.authorizedBot(header, SECRET), false)
  assert.equal(helper.authorizedBot(`Bearer ${SECRET}`, SECRET), true)
  assert.equal(helper.authorizedBot(`Bearer ${SECRET}`, undefined), false)
  for (const secret of ['', undefined]) {
    const endpoint = route(database(fixture()), secret ?? '')
    assert.equal((await endpoint.GET(request(), params())).status, 401)
    assert.equal(endpoint.connections(), 0)
  }
  const endpoint = route(database(fixture()))
  assert.equal((await endpoint.GET(request('', 'wrong'), params())).status, 401)
  assert.equal(endpoint.connections(), 0)
  assert.equal(endpoint.PUT, undefined)
  assert.equal(endpoint.DELETE, undefined)
  assert.equal((await endpoint.POST(request('', 'wrong'), params())).status, 401, 'la agenda del bot también exige el secreto')
  assert.equal(endpoint.connections(), 0)
})

test('disabled, absent or uninstalled settings return 403 before any other reads', async () => {
  for (const settings of [[], [{ clinic_id: CLINIC, enabled: false }]]) {
    const data = fixture(); data.clinic_bot_settings = settings
    const db = database(data)
    const response = await route(db).GET(request('?phone=099123456'), params())
    assert.equal(response.status, 403)
    assert.equal(db.calls.length, 1)
  }
  const db = database(fixture(), { clinic_bot_settings: { code: '42P01' } })
  assert.equal((await route(db).GET(request(), params())).status, 403)
})

test('catalog emits active public data and only enabled links, without creating QR settings', async () => {
  const db = database(fixture())
  const response = await route(db).GET(request(), params())
  assert.equal(response.status, 200)
  assert.match(response.headers['Cache-Control'], /no-store/)
  assert.equal(response.headers.Vary, 'Authorization')
  const body = plain(response.body)
  assert.equal(body.clinic.name, 'Clínica A')
  assert.equal(body.clinic.address, 'Calle 1')
  assert.equal(body.branches.length, 1)
  assert.equal(body.branches[0].phone, '25000000')
  assert.deepEqual(body.branches[0].schedule, { lunes: { enabled: true, start: '08:00', end: '17:00' } })
  assert.deepEqual(body.plans, [{ id: 'p1', name: 'Cuponera 10', price: 2000, sessionCount: 10 }])
  assert.equal(body.links.enrollment, `/alta-paciente/${CLINIC}`)
  assert.equal('payment' in body.links, false)
  assert.deepEqual(body.links.reservations, [{ branchId: BRANCH, url: `/reservas/${BRANCH}` }])
  assert.equal(JSON.stringify(body).includes('private'), false)
  assert.ok(!db.calls.some(c => c.table === 'patients'))
})

test('disabled bookings, basic subscription and absent QR settings expose no links', async () => {
  const data = fixture()
  data.clinics[0].subscription_plan = 'basic'
  data.clinic_admin_settings = []
  data.clinic_bot_settings[0].address = null
  data.clinic_bot_settings[0].branch_contacts = {}
  let result = await helper.readBotConnector(database(data), CLINIC)
  assert.deepEqual(plain(result.links), { reservations: [] })
  assert.equal(result.clinic.address, null)
  assert.equal(result.branches[0].address, null)
  data.clinics[0].subscription_plan = 'premium'
  data.clinic_branches[0].online_booking_enabled = false
  result = await helper.readBotConnector(database(data), CLINIC)
  assert.equal(result.links.reservations.length, 0)
})

test('patient result includes exactly name, next confirmed appointment and debt flag', async () => {
  const db = database(fixture())
  const result = await helper.readBotConnector(db, CLINIC, '+598 (99) 123-456', new Date('2026-12-24T01:00:00Z'))
  assert.deepEqual(plain(result), { patient: { name: 'Ana Pérez', nextAppointment: { date: '2026-12-23', startTime: '23:00:00', endTime: '23:30:00' }, hasDebt: true } })
  assert.equal(JSON.stringify(result).includes('SECRET'), false)
  for (const c of db.calls) assert.doesNotMatch(c.columns, /medical|allerg|medication|diagnos|notes|description/)
  assert.deepEqual(db.calls.find(c => c.table === 'patients').columns, 'id,first_name,last_name,phone')
})

test('lookup normalizes phones, rejects ambiguity and never matches another clinic', async () => {
  assert.equal(helper.normalizeBotPhone('099 123 456'), '59899123456')
  assert.equal(helper.normalizeBotPhone('00598 99 123 456'), '59899123456')
  assert.equal(helper.normalizeBotPhone('2400 0000'), '59824000000')
  assert.equal(helper.normalizeBotPhone('+54 9 11 1234 5678'), '5491112345678')
  assert.equal(helper.normalizeBotPhone('hello'), null)
  const data = fixture()
  data.patients = data.patients.filter(p => p.clinic_id === OTHER)
  assert.deepEqual(plain(await helper.readBotConnector(database(data), CLINIC, '099123456')), { patient: null })
  data.patients.push(...fixture().patients.filter(p => p.clinic_id === CLINIC))
  data.patients.push({ ...data.patients[1], id: 'second', first_name: 'Second' })
  const response = await route(database(data)).GET(request('?phone=099123456'), params())
  assert.equal(response.status, 409)
  assert.deepEqual(plain(response.body), { error: 'ambiguous_patient' })
})

test('patient without future confirmed appointments or pending positive debt returns null and false', async () => {
  const data = fixture()
  data.appointments = []
  data.payments = [
    { id: 'other-debt', clinic_id: OTHER, patient_id: 'patient', status: 'pendiente', amount: 100 },
    { id: 'paid', clinic_id: CLINIC, patient_id: 'patient', status: 'pagado', amount: 100 },
    { id: 'zero', clinic_id: CLINIC, patient_id: 'patient', status: 'pendiente', amount: 0 },
  ]
  const result = await helper.readBotConnector(database(data), CLINIC, '099123456')
  assert.equal(result.patient.hasDebt, false)
  assert.equal(result.patient.nextAppointment, null)
})

test('pagination finds a patient beyond the first 1000 rows', async () => {
  const data = fixture()
  data.patients = Array.from({ length: 1001 }, (_, i) => ({ id: `a${String(i).padStart(4, '0')}`, clinic_id: CLINIC, first_name: 'Other', last_name: 'Patient', phone: '099000000' }))
  data.patients.push({ id: 'zlast', clinic_id: CLINIC, first_name: 'Last', last_name: 'Patient', phone: '099123456' })
  const db = database(data)
  assert.equal((await helper.readBotConnector(db, CLINIC, '099123456')).patient.name, 'Last Patient')
  assert.equal(db.calls.filter(c => c.table === 'patients').length, 2)
})

test('invalid requests and database failures return sanitized errors', async () => {
  const endpoint = route(database(fixture()))
  assert.equal((await endpoint.GET(request(), params('invalid'))).status, 400)
  assert.equal((await endpoint.GET(request('?phone='), params())).status, 400)
  assert.equal((await endpoint.GET(request('?phone=099123456&phone=099000000'), params())).status, 400)
  assert.equal((await endpoint.GET(request('?operation=delete'), params())).status, 400)
  const response = await route(database(fixture(), { payments: { message: 'SECRET DATABASE DETAIL' } })).GET(request('?phone=099123456'), params())
  assert.equal(response.status, 503)
  assert.deepEqual(plain(response.body), { error: 'connector_unavailable' })
})

test('migration is disabled by default and grants only service-role reads (not executed)', () => {
  const sql = fs.readFileSync(path.join(__dirname, '../supabase/migrations/20261224_clinic_bot_settings.sql'), 'utf8')
  assert.match(sql, /enabled boolean not null default false/)
  assert.match(sql, /enable row level security/)
  assert.match(sql, /revoke all on public\.clinic_bot_settings from public, anon, authenticated, service_role/)
  assert.match(sql, /grant select on public\.clinic_bot_settings to service_role/)
  assert.doesNotMatch(sql, /grant (all|insert|update|delete)/i)
})
