const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const ts = require('typescript')

function loadModule(relative, stubs = {}, cache = new Map()) {
  const filename = path.resolve(__dirname, '..', relative)
  if (cache.has(filename)) return cache.get(filename)
  const code = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText
  const exports = {}
  cache.set(filename, exports)
  vm.runInNewContext(code, { exports, console, Date, Set, Map, Promise, require(name) {
    if (name in stubs) return stubs[name]
    if (name.startsWith('.')) return loadModule(path.relative(path.resolve(__dirname, '..'), path.resolve(path.dirname(filename), name + '.ts')), stubs, cache)
    return require(name)
  } }, { filename })
  return exports
}

const { resourcesForRoute, createResourceLoader } = loadModule('lib/clinic-data-loading.ts')
const { readAllPages } = loadModule('lib/supabase/read-pages.ts')
const { reportDateRange } = loadModule('lib/report-range.ts')

test('direct entry only requests the screen dependencies, including dialog prerequisites', () => {
  assert.deepEqual(Array.from(resourcesForRoute('/pacientes', false)), [])
  assert.deepEqual(Array.from(resourcesForRoute('/pacientes/nuevo', false)), [])
  assert.deepEqual(Array.from(resourcesForRoute('/reportes', false)), [])
  assert.deepEqual(Array.from(resourcesForRoute('/gastos', false)), ['expenses'])
  assert.deepEqual(Array.from(resourcesForRoute('/insumos', false)), ['supplies', 'supplyMovements'])
  assert.ok(!resourcesForRoute('/agenda', false).includes('appointments'))
  assert.ok(resourcesForRoute('/agenda', false).includes('professionals'))
  assert.ok(resourcesForRoute('/sesiones', false).includes('payments'))
  assert.ok(resourcesForRoute('/sesiones', true).includes('billingPlans'))
  assert.ok(!resourcesForRoute('/sesiones', true).includes('templates'))
  assert.ok(resourcesForRoute('/pacientes/patient-a', false).includes('patient:patient-a'))
  assert.ok(!resourcesForRoute('/pacientes/patient-a', false).includes('patients'))
  assert.equal(resourcesForRoute('/dashboard', false).length, 3)
  assert.deepEqual(Array.from(resourcesForRoute('/login', false)), [])
})

test('navigation shares in-flight resources and retains successful loads', async () => {
  const loader = createResourceLoader()
  const calls = []
  let finish
  const pending = new Promise(resolve => { finish = resolve })
  const fetch = async key => { calls.push(key); if (key === 'patients') await pending }
  const agenda = loader.load(['patients', 'professionals'], fetch)
  const payments = loader.load(['patients', 'payments'], fetch)
  await Promise.resolve()
  assert.equal(calls.filter(key => key === 'patients').length, 1)
  finish()
  await Promise.all([agenda, payments])
  await loader.load(['patients', 'professionals'], fetch)
  assert.equal(calls.length, 3)
})

test('a failed screen can retry without refetching its successful resources', async () => {
  const loader = createResourceLoader()
  const calls = []
  let fail = true
  const fetch = async key => { calls.push(key); if (key === 'payments' && fail) throw new Error('offline') }
  await assert.rejects(loader.load(['patients', 'payments'], fetch), /offline/)
  fail = false
  await loader.load(['patients', 'payments'], fetch)
  assert.deepEqual(calls, ['patients', 'payments', 'payments'])
  // An unrelated module remains usable after a failure elsewhere.
  await loader.load(['expenses'], fetch)
})

test('filtered reads include more than 1000 rows and reject incomplete results on failure', async () => {
  const source = Array.from({ length: 1201 }, (_, id) => ({ id }))
  const ranges = []
  const rows = await readAllPages(async (from, to) => { ranges.push([from, to]); return { data: source.slice(from, to + 1), error: null } })
  assert.equal(rows.length, 1201)
  assert.deepEqual(ranges, [[0, 499], [500, 999], [1000, 1499]])
  await assert.rejects(readAllPages(async from => from ? { data: null, error: new Error('offline') } : { data: source.slice(0, 500), error: null }), /offline/)
})

test('report boundaries handle leap years, past months and incomplete custom selection', () => {
  const now = new Date(2026, 11, 28)
  const range = (...args) => JSON.parse(JSON.stringify(reportDateRange(...args)))
  assert.deepEqual(range('mes_especifico', '2024-02', undefined, now), { from: '2024-02-01', to: '2024-02-29' })
  assert.deepEqual(range('ultimos_6_meses', '', undefined, now), { from: '2026-07-01', to: '2026-12-31' })
  assert.deepEqual(range('anio_actual', '', undefined, now), { from: '2026-01-01', to: '2026-12-31' })
  assert.deepEqual(range('personalizado', '', { from: new Date(2026, 0, 3) }, now), { from: '2026-01-03', to: '2026-01-03' })
})

function database(tables) {
  const calls = []
  return { calls, from(table) {
    const call = { table, filters: [], orders: [] }
    calls.push(call)
    const query = {
      select(columns) { call.columns = columns; return query },
      eq(column, value) { call.filters.push(['eq', column, value]); return query },
      gte(column, value) { call.filters.push(['gte', column, value]); return query },
      lte(column, value) { call.filters.push(['lte', column, value]); return query },
      in(column, values) { call.filters.push(['in', column, values]); return query },
      or(value) { call.or = value; return query },
      order(column) { call.orders.push(column); return query },
      limit(value) { call.limit = value; return query },
      range(from, to) { call.range = [from, to]; return Promise.resolve(result()) },
      then(resolve, reject) { return Promise.resolve(result()).then(resolve, reject) },
    }
    function result() {
      let rows = (tables[table] ?? []).filter(row => call.filters.every(([op, column, value]) => {
        if (op === 'eq') return row[column] === value
        if (op === 'gte') return row[column] >= value
        if (op === 'lte') return row[column] <= value
        return value.includes(row[column])
      }))
      if (call.or) {
        const intervals = [...call.or.matchAll(/date.gte.([\d-]+),date.lte.([\d-]+)/g)]
        rows = rows.filter(row => intervals.some(([, from, to]) => row.date >= from && row.date <= to))
      }
      rows = [...rows].sort((a, b) => {
        for (const key of call.orders) { const cmp = String(a[key]).localeCompare(String(b[key])); if (cmp) return cmp }
        return 0
      })
      if (call.range) rows = rows.slice(call.range[0], call.range[1] + 1)
      if (call.limit) rows = rows.slice(0, call.limit)
      return { data: rows, error: null }
    }
    return query
  } }
}

test('calendar queries apply dates and branch, while pending requests include other months', async () => {
  const db = database({ appointments: [
    { id: 'a', clinic_id: 'clinic', branch_id: 'one', date: '2026-12-28', start_time: '09:00', status: 'programado' },
    { id: 'b', clinic_id: 'clinic', branch_id: 'two', date: '2026-12-28', start_time: '09:00', status: 'programado' },
    { id: 'c', clinic_id: 'clinic', branch_id: 'one', date: '2027-03-01', start_time: '09:00', status: 'pendiente_confirmacion' },
  ] })
  const { fetchAppointmentsFromSupabase } = loadModule('lib/supabase/appointments.ts', {
    './client': { getSupabaseClient: () => db }, './storage': {},
  })
  const visible = await fetchAppointmentsFromSupabase('clinic', { from: '2026-12-28', to: '2027-01-03', branchId: 'one' })
  assert.deepEqual(Array.from(visible, item => item.id), ['a'])
  const pending = await fetchAppointmentsFromSupabase('clinic', { status: 'pendiente_confirmacion' })
  assert.deepEqual(Array.from(pending, item => item.id), ['c'])
  assert.ok(db.calls.every(call => call.orders.includes('id')))
})

test('reports keep selected period and trend, fetch names, and never hydrate attachments', async () => {
  const payment = { clinic_id: 'clinic', patient_id: 'old', amount: '125', status: 'pagado', method: 'efectivo', attachments: [{ storagePath: 'receipt' }] }
  const db = database({
    payments: [
      { ...payment, id: 'historic', date: '2024-02-01' },
      { ...payment, id: 'gap', date: '2025-01-01' },
      { ...payment, id: 'trend', date: '2026-12-01' },
      { ...payment, id: 'foreign', date: '2024-02-01', clinic_id: 'another-clinic' },
    ],
    patients: [
      { id: 'old', clinic_id: 'clinic', first_name: 'Ana', last_name: 'Pérez', created_at: '2020-01-01T10:00:00Z' },
      { id: 'new', clinic_id: 'clinic', first_name: 'Luis', last_name: 'Pérez', created_at: '2024-02-29T10:00:00Z' },
    ],
  })
  const { fetchReportData } = loadModule('lib/supabase/reports.ts', {
    './client': { getSupabaseClient: () => db },
    './storage': { getSignedDocumentUrl: () => { throw new Error('Report must not request attachments') } },
  })
  const report = await fetchReportData('clinic', { from: '2024-02-01', to: '2024-02-29' }, { from: '2026-07-01', to: '2026-12-31' })
  assert.deepEqual(Array.from(report.payments, row => row.id), ['historic', 'trend'])
  assert.equal(report.payments[0].amount, 125)
  assert.equal(report.patients.length, 2)
  assert.equal(report.patients.filter(p => p.createdAt.startsWith('2024-02')).length, 1)
  assert.ok(db.calls.filter(c => c.table === 'patients').every(c => !c.columns.includes('medical_history')))
  assert.ok(db.calls.filter(c => c.table === 'payments').every(c => !c.columns.includes('attachments')))
})

test('notification dropdown reads only eight appointments and their patient names', async () => {
  const db = database({
    appointments: Array.from({ length: 10 }, (_, id) => ({ id: String(id), clinic_id: 'clinic', date: '2026-12-28', status: 'programado', patient_id: 'p', start_time: '09:00' })),
    patients: [{ id: 'p', clinic_id: 'clinic', first_name: 'Ana', last_name: 'Pérez' }],
  })
  const { fetchTodayAppointmentNotices } = loadModule('lib/supabase/appointments.ts', { './client': { getSupabaseClient: () => db }, './storage': {} })
  const notices = await fetchTodayAppointmentNotices('clinic', '2026-12-28')
  assert.equal(notices.length, 8)
  assert.equal(notices[0].patientName, 'Ana Pérez')
  assert.equal(db.calls.find(call => call.table === 'patients').columns, 'id, first_name, last_name')
})
