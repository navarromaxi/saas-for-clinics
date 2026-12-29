const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const ts = require('typescript')
const source = fs.readFileSync(path.join(__dirname, '../lib/clinic-assistant.ts'), 'utf8')
const output = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText
const context = { exports: {}, Intl, Date, Set, Map, Promise, Math, Number, String, JSON, Array, Object, Error, AbortSignal, process, console, fetch: undefined }
vm.runInNewContext(output, context)
const { clinicReport, findPatient, patientClinical, TOOLS, CLINICAL_TOOL, instructions } = context.exports

const tables = {
  patients: [
    { id: 'p1', first_name: 'Ana', last_name: 'Pérez', cedula: '1.111.111-1', phone: '099111222', email: 'a@x.com', status: 'activo', created_at: '2026-12-02T10:00:00Z' },
    { id: 'p2', first_name: 'Luis', last_name: 'Gómez', cedula: '2.222.222-2', phone: '099333444', email: '', status: 'activo', created_at: '2026-11-02T10:00:00Z' },
    { id: 'p3', first_name: 'Ana', last_name: 'Pereira', cedula: '3.333.333-3', phone: '099555666', email: '', status: 'inactivo', created_at: '2026-01-02T10:00:00Z' },
  ],
  appointments: [
    { patient_id: 'p1', date: '2026-12-24', start_time: '10:00:00', end_time: '11:00:00', status: 'programado', type: 'Evaluación', professional_name: 'Dra. Ruiz' },
    { patient_id: 'p1', date: '2026-12-10', start_time: '09:00:00', end_time: '10:00:00', status: 'no_asistio', type: 'Sesión', professional_name: 'Dra. Ruiz' },
    { patient_id: null, requester_first_name: 'Marta', requester_last_name: 'Silva', date: '2026-12-24', start_time: '12:00:00', end_time: '13:00:00', status: 'pendiente_confirmacion', type: 'Sesión', professional_name: null },
  ],
  payments: [
    { patient_id: 'p1', amount: '1200', date: '2026-12-05', method: 'efectivo', status: 'pagado', payment_kind: 'individual', description: 'Sesión', package_sessions_total: null, linked_session_ids: null },
    { patient_id: 'p1', amount: '5000', date: '2026-12-06', method: 'transferencia', status: 'pagado', payment_kind: 'cuponera', description: 'Cuponera 5', package_sessions_total: 5, linked_session_ids: ['s1', 's2'] },
    { patient_id: 'p2', amount: '800', date: '2026-12-07', method: 'efectivo', status: 'pendiente', payment_kind: 'individual', description: 'Sesión', package_sessions_total: null, linked_session_ids: null },
    { patient_id: 'p1', amount: '999', date: '2026-11-07', method: 'efectivo', status: 'pagado', payment_kind: 'individual', description: 'Vieja', package_sessions_total: null, linked_session_ids: null },
  ],
  sessions: [{ patient_id: 'p1', date: '2026-12-01' }, { patient_id: 'p1', date: '2026-12-08' }],
  waiting_list_entries: [{ patient_id: null, contact_name: 'Rosa', contact_phone: '098777888', priority: 'alta', preferred_days: ['lunes'], preferred_time: 'tarde', added_at: '2026-12-01T00:00:00Z', status: 'esperando' }],
  clinics: [{ id: 'c1', name: 'Clínica Demo', address: 'Calle 1', phone: '1', email: 'c@x.com' }],
  clinic_branches: [{ clinic_id: 'c1', name: 'Central', is_active: true, is_primary: true }],
  billing_plans: [{ clinic_id: 'c1', name: 'Sesión', plan_type: 'sesion_individual', price: '1200', session_count: null, is_active: true }],
}
const selected = []
const fake = {
  from(t) {
    let rows = [...(tables[t] ?? [])]
    const q = {
      select: (cols) => { selected.push(`${t}:${cols}`); return q },
      eq: (k, v) => { rows = rows.filter((r) => r[k] === undefined || r[k] === v || k === 'clinic_id'); return q },
      neq: (k, v) => { rows = rows.filter((r) => r[k] !== v); return q },
      gte: (k, v) => { rows = rows.filter((r) => r[k] >= v); return q },
      lte: (k, v) => { rows = rows.filter((r) => r[k] <= v); return q },
      order: () => q, limit: () => q,
      range: () => Promise.resolve({ data: rows, error: null }),
      maybeSingle: () => Promise.resolve({ data: rows[0] ?? null, error: null }),
      then: (f) => f({ data: rows, error: null }),
    }
    return q
  },
}
const now = Date.UTC(2026, 11, 23, 15)
const CLINICAL = /medical|allerg|diagnos|medication|contraindic|notes|objectives|evolution|techniques|dental|emergency/i

test('ingresos: suma solo lo pagado del período y desglosa por medio', async () => {
  const r = await clinicReport(fake, 'c1', { report: 'income' }, now)
  assert.equal(r.totalAmount, 6200)
  assert.equal(r.byMethod.efectivo.total, 1200)
  assert.equal(r.byMethod.transferencia.total, 5000)
})

test('deudas: pagos pendientes con el nombre del paciente', async () => {
  const r = await clinicReport(fake, 'c1', { report: 'debts' }, now)
  assert.equal(r.totalOwed, 800)
  assert.equal(r.pendingPayments.rows[0].patient, 'Luis Gómez')
})

test('cuponeras: sesiones que quedan sin usar', async () => {
  const r = await clinicReport(fake, 'c1', { report: 'cuponeras' }, now)
  assert.equal(r.cuponeras.rows[0].sessionsLeft, 3)
  assert.equal(r.cuponeras.rows[0].patient, 'Ana Pérez')
})

test('turnos: lista del día con paciente o reserva online, y valida el rango', async () => {
  const r = await clinicReport(fake, 'c1', { report: 'appointments', from: '2026-12-24', to: '2026-12-24' }, now)
  assert.equal(r.appointments.total, 2)
  assert.ok(r.appointments.rows.some((a) => a.patient === 'Ana Pérez'))
  assert.ok(r.appointments.rows.some((a) => /reserva online/.test(a.patient)))
  const bad = await clinicReport(fake, 'c1', { report: 'appointments', from: '2026-01-01', to: '2026-12-31' }, now)
  assert.equal(bad.ok, false)
})

test('ficha de paciente: administrativa, con totales y sin datos clínicos', async () => {
  const r = await findPatient(fake, 'c1', { query: 'ana perez' }, now)
  assert.equal(r.matches.length, 1)
  const m = r.matches[0]
  assert.equal(m.sessionsDone, 2)
  assert.equal(m.noShows, 1)
  assert.equal(m.paymentStats.totalPayments, 3)
  assert.equal(m.cuponeras[0].sessionsLeft, 3)
  assert.equal(m.nextAppointments[0].date, '2026-12-24')
  assert.equal((await findPatient(fake, 'c1', { query: 'ana' }, now)).matches?.length ?? 2, 2)
  assert.equal((await findPatient(fake, 'c1', { query: '2.222.222-2' }, now)).matches[0].patient.name, 'Luis Gómez')
  assert.equal((await findPatient(fake, 'c1', { query: '099333444' }, now)).matches[0].patient.name, 'Luis Gómez')
})

test('las consultas generales nunca piden columnas clínicas; lo clínico solo por patient_clinical', async () => {
  await findPatient(fake, 'c1', { query: 'ana perez' }, now)
  for (const r of ['clinic_info', 'appointments', 'income', 'payments', 'debts', 'cuponeras', 'waiting_list', 'patients_summary']) await clinicReport(fake, 'c1', { report: r }, now)
  assert.ok(selected.length > 10)
  assert.deepEqual(selected.filter((s) => CLINICAL.test(s.split(':')[1])), [])
  assert.equal(JSON.stringify(TOOLS.map((t) => t.name).sort()), JSON.stringify(['clinic_report', 'find_patient', 'reply']))
  assert.match(instructions('Demo', '', now), /NO tenés acceso a datos clínicos/)
})

test('datos clínicos: solo con la herramienta aparte, y las instrucciones cambian según el permiso', async () => {
  assert.match(instructions('Demo', '', now, false), /NO tenés acceso a datos clínicos/)
  assert.match(instructions('Demo', '', now, true), /patient_clinical/)
  assert.equal(TOOLS.some((t) => t.name === 'patient_clinical'), false)
  assert.equal(CLINICAL_TOOL.name, 'patient_clinical')
  assert.equal((await patientClinical(fake, 'c1', { patientId: 'no-es-un-id' })).ok, false)
})
