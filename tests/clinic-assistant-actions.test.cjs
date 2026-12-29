const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const ts = require('typescript')
process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-secret'
const source = fs.readFileSync(path.join(__dirname, '../lib/clinic-assistant-actions.ts'), 'utf8')
const output = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText
const context = { exports: {}, require, Intl, Date, Set, Map, Promise, Math, Number, String, JSON, Array, Object, Error, Buffer, process, console }
vm.runInNewContext(output, context)
const { proposeAction, executeAction, makeToken } = context.exports

const P1 = '11111111-1111-4111-8111-111111111111', P2 = '22222222-2222-4222-8222-222222222222'
const PAY1 = '33333333-3333-4333-8333-333333333333', AP1 = '44444444-4444-4444-8444-444444444444'
function makeDb(extra = {}) {
  const t = {
    patients: [{ id: P1, clinic_id: 'c1', first_name: 'Ana', last_name: 'Pérez', cedula: '1.111.111-1', status: 'activo' }, { id: P2, clinic_id: 'c2', first_name: 'Otra', last_name: 'Clínica', cedula: '9.999.999-9', status: 'activo' }],
    clinic_branches: [{ clinic_id: 'c1', id: 'b1', name: 'Central', is_active: true }],
    professionals: [{ clinic_id: 'c1', first_name: 'Laura', last_name: 'Ruiz', is_active: true }],
    appointments: [{ id: AP1, clinic_id: 'c1', patient_id: P1, date: '2026-12-30', start_time: '10:00:00', end_time: '11:00:00', status: 'programado', professional_name: 'Laura Ruiz' }],
    payments: [{ id: PAY1, clinic_id: 'c1', patient_id: P1, amount: 800, status: 'pendiente', description: 'Sesión' }],
    clinics: [{ id: 'c1', clinic_type: 'physio' }],
    ...extra,
  }
  const db = {
    t,
    from(name) {
      let rows = t[name] ??= []
      let op = null, patch = null, ins = null
      const filters = []
      const apply = () => rows.filter((r) => filters.every(([k, v, neg]) => (neg ? r[k] !== v : r[k] === v)))
      const q = {
        select: () => q, limit: () => q, order: () => q,
        eq: (k, v) => { filters.push([k, v]); return q },
        neq: (k, v) => { filters.push([k, v, true]); return q },
        insert: (row) => { op = 'insert'; ins = row; return q },
        update: (p) => { op = 'update'; patch = p; return q },
        maybeSingle: () => Promise.resolve({ data: apply()[0] ?? null, error: null }),
        then: (f) => {
          if (op === 'insert') { if (rows.some((r) => r.id === ins.id)) return f({ data: null, error: { code: '23505' } }); rows.push(ins); return f({ data: null, error: null }) }
          if (op === 'update') { const hit = apply(); hit.forEach((r) => Object.assign(r, patch)); return f({ data: hit.map((r) => ({ id: r.id })), error: null }) }
          return f({ data: apply(), error: null })
        },
      }
      return q
    },
  }
  return db
}
const now = Date.UTC(2026, 11, 28, 15)

test('paciente: valida datos, evita cédula repetida y guarda solo tras confirmar', async () => {
  const db = makeDb()
  assert.equal((await proposeAction(db, 'c1', 'u1', 'propose_patient', { firstName: 'Luis', lastName: 'Gómez', cedula: '123', phone: '099111222', dateOfBirth: '1990-01-01' }, now)).ok, false)
  assert.match((await proposeAction(db, 'c1', 'u1', 'propose_patient', { firstName: 'X', lastName: 'Y', cedula: '1111111-1', phone: '099111222', dateOfBirth: '1990-01-01' }, now)).error, /Ya existe/)
  const p = await proposeAction(db, 'c1', 'u1', 'propose_patient', { firstName: 'Luis', lastName: 'Gómez', cedula: '4.444.444-4', phone: '099111222', dateOfBirth: '1990-01-01', email: null, gender: null }, now)
  assert.equal(p.ok, true)
  assert.equal(db.t.patients.length, 2, 'proponer no guarda nada')
  const r = await executeAction(db, 'c1', 'u1', p.token, now)
  assert.equal(r.ok, true)
  assert.equal(db.t.patients.length, 3)
  assert.equal(db.t.patients[2].clinic_id, 'c1')
  assert.equal(db.t.patients[2].gender, 'otro')
  const again = await executeAction(db, 'c1', 'u1', p.token, now)
  assert.equal(again.ok, false, 'confirmar dos veces no duplica')
  assert.equal(db.t.patients.length, 3)
})

test('seguridad del token: otra clínica, otro usuario, vencido o adulterado', async () => {
  const db = makeDb()
  const p = await proposeAction(db, 'c1', 'u1', 'propose_payment', { patientId: P1, amount: 1200, method: 'efectivo', status: 'pagado', kind: 'individual' }, now)
  assert.equal(p.ok, true)
  assert.equal((await executeAction(db, 'c2', 'u1', p.token, now)).ok, false)
  assert.equal((await executeAction(db, 'c1', 'u2', p.token, now)).ok, false)
  assert.equal((await executeAction(db, 'c1', 'u1', p.token, now + 16 * 60000)).ok, false)
  const [body, sig] = p.token.split('.')
  const forged = Buffer.from(JSON.stringify({ ...JSON.parse(Buffer.from(body, 'base64url')), d: { patientId: P1, amount: 1, method: 'efectivo', status: 'pagado', kind: 'individual', date: '2026-12-28' } })).toString('base64url') + '.' + sig
  assert.equal((await executeAction(db, 'c1', 'u1', forged, now)).ok, false)
  assert.equal((await executeAction(db, 'c1', 'u1', 'basura', now)).ok, false)
  assert.equal(db.t.payments.length, 1)
})

test('pago: cuponera, tarjeta sin tipo, paciente de otra clínica y odontología', async () => {
  const db = makeDb()
  assert.match((await proposeAction(db, 'c1', 'u1', 'propose_payment', { patientId: P2, amount: 100, method: 'efectivo', status: 'pagado', kind: 'individual' }, now)).error, /No encontré/)
  assert.match((await proposeAction(db, 'c1', 'u1', 'propose_payment', { patientId: P1, amount: 100, method: 'tarjeta', status: 'pagado', kind: 'individual' }, now)).error, /crédito o débito/)
  assert.match((await proposeAction(db, 'c1', 'u1', 'propose_payment', { patientId: P1, amount: 100, method: 'efectivo', status: 'pagado', kind: 'cuponera', sessions: 1 }, now)).error, /sesiones/)
  const p = await proposeAction(db, 'c1', 'u1', 'propose_payment', { patientId: P1, amount: 5000, method: 'tarjeta', cardType: 'credito', cardBrand: 'VISA', status: 'pagado', kind: 'cuponera', sessions: 5 }, now)
  assert.equal(p.ok, true)
  assert.match(p.summary, /Cuponera de 5 sesiones/)
  assert.equal((await executeAction(db, 'c1', 'u1', p.token, now)).ok, true)
  const row = db.t.payments.at(-1)
  assert.equal(row.package_sessions_total, 5); assert.equal(row.card_type, 'credito'); assert.equal(row.clinic_id, 'c1'); assert.equal(row.status, 'pagado')
  const dental = makeDb({ clinics: [{ id: 'c1', clinic_type: 'dental' }] })
  assert.match((await proposeAction(dental, 'c1', 'u1', 'propose_payment', { patientId: P1, amount: 100, method: 'efectivo', status: 'pagado', kind: 'cuponera', sessions: 5 }, now)).error, /odontología/)
})

test('turno: fecha pasada, superposición del profesional y profesional inexistente', async () => {
  const db = makeDb()
  const base = { patientId: P1, date: '2026-12-30', startTime: '10:30', endTime: '11:30', type: null, professional: 'laura ruiz', branch: null, notes: null, allowOverlap: false }
  assert.match((await proposeAction(db, 'c1', 'u1', 'propose_appointment', { ...base, date: '2026-12-01' }, now)).error, /ya pasó/)
  assert.match((await proposeAction(db, 'c1', 'u1', 'propose_appointment', base, now)).error, /se superpone/)
  assert.match((await proposeAction(db, 'c1', 'u1', 'propose_appointment', { ...base, professional: 'Pedro' }, now)).error, /No encontré a ese profesional/)
  const ok = await proposeAction(db, 'c1', 'u1', 'propose_appointment', { ...base, startTime: '12:00', endTime: null }, now)
  assert.equal(ok.ok, true)
  assert.match(ok.summary, /12:00 a 13:00/)
  assert.equal((await executeAction(db, 'c1', 'u1', ok.token, now)).ok, true)
  const row = db.t.appointments.at(-1)
  assert.equal(row.status, 'programado'); assert.equal(row.branch_id, 'b1'); assert.equal(row.professional_name, 'Laura Ruiz'); assert.equal(row.booking_source, 'manual')
})

test('varias sucursales: obliga a elegir', async () => {
  const db = makeDb({ clinic_branches: [{ clinic_id: 'c1', id: 'b1', name: 'Central', is_active: true }, { clinic_id: 'c1', id: 'b2', name: 'Pocitos', is_active: true }] })
  const a = { patientId: P1, date: '2026-12-30', startTime: '15:00', endTime: null, type: null, professional: null, branch: null, notes: null, allowOverlap: false }
  assert.match((await proposeAction(db, 'c1', 'u1', 'propose_appointment', a, now)).error, /varias sucursales/)
  assert.equal((await proposeAction(db, 'c1', 'u1', 'propose_appointment', { ...a, branch: 'pocitos' }, now)).ok, true)
})

test('marcar deuda pagada y cambiar estado de turno; no toca otras clínicas', async () => {
  const db = makeDb()
  const p = await proposeAction(db, 'c1', 'u1', 'propose_pay_pending', { paymentId: PAY1, method: 'transferencia', cardType: null, cardBrand: null }, now)
  assert.equal(p.ok, true)
  assert.equal((await executeAction(db, 'c1', 'u1', p.token, now)).ok, true)
  assert.equal(db.t.payments[0].status, 'pagado'); assert.equal(db.t.payments[0].method, 'transferencia')
  assert.match((await proposeAction(db, 'c1', 'u1', 'propose_pay_pending', { paymentId: PAY1, method: 'efectivo', cardType: null, cardBrand: null }, now)).error, /ya no está pendiente/)
  const s = await proposeAction(db, 'c1', 'u1', 'propose_appointment_status', { appointmentId: AP1, status: 'cancelado' }, now)
  assert.equal(s.ok, true)
  assert.equal((await executeAction(db, 'c1', 'u1', s.token, now)).ok, true)
  assert.equal(db.t.appointments[0].status, 'cancelado')
  assert.match((await proposeAction(makeDb(), 'c2', 'u1', 'propose_appointment_status', { appointmentId: AP1, status: 'cancelado' }, now)).error, /No encontré/)
})

test('turno y cambio de estado sincronizan con Google (crear/actualizar/borrar) y avisan; si falla, igual guarda', async () => {
  const db = makeDb()
  const calls = []
  const hooks = { syncGoogle: async (id, action) => { calls.push([id, action]); return 'synced' } }
  const a = { patientId: P1, date: '2026-12-30', startTime: '15:00', endTime: null, type: null, professional: null, branch: null, notes: null, allowOverlap: false }
  const p = await proposeAction(db, 'c1', 'u1', 'propose_appointment', a, now)
  const r = await executeAction(db, 'c1', 'u1', p.token, now, hooks)
  assert.equal(r.ok, true); assert.equal(r.refresh, true)
  assert.match(r.message, /Google Calendar/)
  assert.deepEqual(calls[0][1], 'upsert')
  const s = await proposeAction(db, 'c1', 'u1', 'propose_appointment_status', { appointmentId: AP1, status: 'cancelado' }, now)
  await executeAction(db, 'c1', 'u1', s.token, now, { syncGoogle: async (id, action) => { calls.push([id, action]); return 'deleted' } })
  assert.equal(calls[1][1], 'delete')
  const db2 = makeDb()
  const p2 = await proposeAction(db2, 'c1', 'u1', 'propose_appointment', a, now)
  const r2 = await executeAction(db2, 'c1', 'u1', p2.token, now, { syncGoogle: async () => 'failed' })
  assert.equal(r2.ok, true); assert.match(r2.message, /no pude sincronizarlo/)
  const p3 = await proposeAction(makeDb(), 'c1', 'u1', 'propose_appointment', a, now)
  assert.match((await executeAction(makeDb(), 'c1', 'u1', p3.token, now, { syncGoogle: async () => 'branch_not_connected' })).message, /no tiene Google Calendar conectado/)
})

test('editar datos del paciente: valida y muestra antes/después', async () => {
  const db = makeDb({ patients: [{ id: P1, clinic_id: 'c1', first_name: 'Ana', last_name: 'Pérez', cedula: '1', phone: '099111222', email: '', address: '', status: 'activo' }] })
  assert.match((await proposeAction(db, 'c1', 'u1', 'propose_patient_update', { patientId: P1, phone: '12', email: null, address: null, status: null }, now)).error, /teléfono/)
  assert.match((await proposeAction(db, 'c1', 'u1', 'propose_patient_update', { patientId: P1, phone: null, email: null, address: null, status: null }, now)).error, /Falta qué dato/)
  const p = await proposeAction(db, 'c1', 'u1', 'propose_patient_update', { patientId: P1, phone: '098765432', email: null, address: null, status: 'inactivo' }, now)
  assert.match(p.summary, /099111222 → 098765432/)
  assert.equal((await executeAction(db, 'c1', 'u1', p.token, now)).ok, true)
  assert.equal(db.t.patients[0].phone, '098765432'); assert.equal(db.t.patients[0].status, 'inactivo'); assert.equal(db.t.patients[0].email, '')
})

test('mover turno: no mueve al pasado ni a un horario ocupado, ignora su propio horario y sincroniza Google', async () => {
  const db = makeDb()
  assert.match((await proposeAction(db, 'c1', 'u1', 'propose_move_appointment', { appointmentId: AP1, date: '2026-12-01', startTime: null, endTime: null, allowOverlap: false }, now)).error, /ya pasó/)
  const same = await proposeAction(db, 'c1', 'u1', 'propose_move_appointment', { appointmentId: AP1, date: null, startTime: '10:30', endTime: null, allowOverlap: false }, now)
  assert.equal(same.ok, true, 'el turno no choca consigo mismo')
  db.t.appointments.push({ id: '55555555-5555-4555-8555-555555555555', clinic_id: 'c1', patient_id: P1, date: '2026-12-31', start_time: '09:00:00', end_time: '10:00:00', status: 'programado', professional_name: 'Laura Ruiz' })
  assert.match((await proposeAction(db, 'c1', 'u1', 'propose_move_appointment', { appointmentId: AP1, date: '2026-12-31', startTime: '09:30', endTime: null, allowOverlap: false }, now)).error, /se superpone/)
  const calls = []
  const ok = await proposeAction(db, 'c1', 'u1', 'propose_move_appointment', { appointmentId: AP1, date: '2026-12-31', startTime: '11:00', endTime: null, allowOverlap: false }, now)
  assert.match(ok.summary, /2026-12-31 de 11:00 a 12:00/)
  const r = await executeAction(db, 'c1', 'u1', ok.token, now, { syncGoogle: async (id, a) => { calls.push(a); return 'synced' } })
  assert.equal(r.ok, true); assert.equal(JSON.stringify(calls), JSON.stringify(['upsert']))
  assert.equal(db.t.appointments[0].date, '2026-12-31'); assert.equal(db.t.appointments[0].start_time, '11:00')
})

test('datos clínicos y sesiones: solo con clinical_access; por defecto se suma a lo existente', async () => {
  const pat = { id: P1, clinic_id: 'c1', first_name: 'Ana', last_name: 'Pérez', cedula: '1', allergies: 'penicilina', current_medications: '', status: 'activo' }
  const off = makeDb({ patients: [pat], clinic_ai_assistant: [{ clinic_id: 'c1', clinical_access: false }] })
  assert.match((await proposeAction(off, 'c1', 'u1', 'propose_patient_clinical_update', { patientId: P1, mode: 'add', allergies: 'látex', medicalHistory: null, contraindications: null, currentMedications: null, diagnosis: null, notes: null }, now)).error, /no tiene activados/)
  assert.match((await proposeAction(off, 'c1', 'u1', 'propose_session', { patientId: P1, evolution: 'bien' }, now)).error, /no tiene activados/)
  const db = makeDb({ patients: [{ ...pat }], clinic_ai_assistant: [{ clinic_id: 'c1', clinical_access: true }] })
  const p = await proposeAction(db, 'c1', 'u1', 'propose_patient_clinical_update', { patientId: P1, mode: 'add', allergies: 'látex', currentMedications: 'ibuprofeno 400', medicalHistory: null, contraindications: null, diagnosis: null, notes: null }, now)
  assert.equal(p.ok, true)
  assert.equal((await executeAction(db, 'c1', 'u1', p.token, now)).ok, true)
  assert.match(db.t.patients[0].allergies, /^penicilina\n28\/12\/2026: látex$/)
  assert.match(db.t.patients[0].current_medications, /ibuprofeno 400/)
  const rep = await proposeAction(db, 'c1', 'u1', 'propose_patient_clinical_update', { patientId: P1, mode: 'replace', allergies: 'ninguna', medicalHistory: null, contraindications: null, currentMedications: null, diagnosis: null, notes: null }, now)
  await executeAction(db, 'c1', 'u1', rep.token, now)
  assert.equal(db.t.patients[0].allergies, 'ninguna')
  assert.match((await proposeAction(db, 'c1', 'u1', 'propose_session', { patientId: P1, date: null, duration: null, type: null, professional: null, branch: null, objectives: null, techniques: null, evolution: null, notes: null }, now)).error, /Falta contar/)
  const s = await proposeAction(db, 'c1', 'u1', 'propose_session', { patientId: P1, date: null, duration: 45, type: null, professional: 'Laura Ruiz', branch: null, objectives: null, techniques: 'ultrasonido', evolution: 'mejora el dolor', notes: null }, now)
  assert.equal(s.ok, true)
  assert.equal((await executeAction(db, 'c1', 'u1', s.token, now)).ok, true)
  const row = db.t.sessions.at(-1)
  assert.equal(row.duration, 45); assert.equal(row.date, '2026-12-28'); assert.equal(row.evolution, 'mejora el dolor'); assert.equal(row.clinic_id, 'c1')
  const revoked = makeDb({ patients: [{ ...pat }], clinic_ai_assistant: [{ clinic_id: 'c1', clinical_access: false }] })
  assert.match((await executeAction(revoked, 'c1', 'u1', p.token, now)).message, /no están activados/)
})

test('reservas online: aprobar sincroniza con Google, rechazar libera el horario; solo si están pendientes', async () => {
  const R = '66666666-6666-4666-8666-666666666666'
  const mk = () => makeDb({ appointments: [{ id: R, clinic_id: 'c1', patient_id: null, requester_first_name: 'Marta', requester_last_name: 'Silva', requester_phone: '098', date: '2026-12-30', start_time: '12:00:00', end_time: '13:00:00', status: 'pendiente_confirmacion' }, { id: AP1, clinic_id: 'c1', status: 'programado', date: '2026-12-30', start_time: '10:00:00', end_time: '11:00:00' }] })
  const db = mk(), calls = []
  const ok = await proposeAction(db, 'c1', 'u1', 'propose_reservation', { appointmentId: R, decision: 'approve' }, now)
  assert.match(ok.summary, /Aprobar la reserva online de Marta Silva/)
  assert.equal((await executeAction(db, 'c1', 'u1', ok.token, now, { syncGoogle: async (id, a) => { calls.push(a); return 'synced' } })).ok, true)
  assert.equal(db.t.appointments[0].status, 'programado'); assert.equal(JSON.stringify(calls), JSON.stringify(['upsert']))
  assert.match((await proposeAction(db, 'c1', 'u1', 'propose_reservation', { appointmentId: R, decision: 'reject' }, now)).error, /ya no está pendiente/)
  const db2 = mk()
  const no = await proposeAction(db2, 'c1', 'u1', 'propose_reservation', { appointmentId: R, decision: 'reject' }, now)
  assert.equal((await executeAction(db2, 'c1', 'u1', no.token, now)).ok, true)
  assert.equal(db2.t.appointments[0].status, 'cancelado')
  assert.match((await proposeAction(db2, 'c1', 'u1', 'propose_reservation', { appointmentId: AP1, decision: 'approve' }, now)).error, /ya no está pendiente/)
})

test('cuponera: descuenta una sesión del paciente, sin repetir ni pasarse', async () => {
  const S1 = '77777777-7777-4777-8777-777777777777', S2 = '88888888-8888-4888-8888-888888888888', S3 = '99999999-9999-4999-8999-999999999999'
  const db = makeDb({ payments: [{ id: PAY1, clinic_id: 'c1', patient_id: P1, status: 'pagado', payment_kind: 'cuponera', package_sessions_total: 2, linked_session_ids: [S1] }], sessions: [{ id: S1, clinic_id: 'c1', patient_id: P1, date: '2026-12-01' }, { id: S2, clinic_id: 'c1', patient_id: P1, date: '2026-12-08' }, { id: S3, clinic_id: 'c1', patient_id: 'otro', date: '2026-12-09' }] })
  assert.match((await proposeAction(db, 'c1', 'u1', 'propose_use_cuponera', { paymentId: PAY1, sessionId: S1 }, now)).error, /ya está descontada/)
  assert.match((await proposeAction(db, 'c1', 'u1', 'propose_use_cuponera', { paymentId: PAY1, sessionId: S3 }, now)).error, /no es de ese paciente/)
  const p = await proposeAction(db, 'c1', 'u1', 'propose_use_cuponera', { paymentId: PAY1, sessionId: S2 }, now)
  assert.match(p.summary, /Le quedarían 0 de 2/)
  assert.equal((await executeAction(db, 'c1', 'u1', p.token, now)).ok, true)
  assert.equal(JSON.stringify(db.t.payments[0].linked_session_ids), JSON.stringify([S1, S2]))
  assert.match((await proposeAction(db, 'c1', 'u1', 'propose_use_cuponera', { paymentId: PAY1, sessionId: S2 }, now)).error, /ya no le quedan/)
})

test('lista de espera, gasto y anular pago', async () => {
  const W = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
  const db = makeDb({ waiting_list_entries: [{ id: W, clinic_id: 'c1', contact_name: 'Rosa', patient_id: null, status: 'esperando' }] })
  assert.match((await proposeAction(db, 'c1', 'u1', 'propose_waiting_add', { patientId: null, contactName: 'Juan', contactPhone: '12', reason: 'rodilla', priority: 'alta', preferredDays: ['lunes'], preferredTime: null, notes: null }, now)).error, /nombre y el teléfono/)
  assert.match((await proposeAction(db, 'c1', 'u1', 'propose_waiting_add', { patientId: P1, contactName: null, contactPhone: null, reason: 'rodilla', priority: 'alta', preferredDays: [], preferredTime: null, notes: null }, now)).error, /qué días/)
  const w = await proposeAction(db, 'c1', 'u1', 'propose_waiting_add', { patientId: P1, contactName: null, contactPhone: null, reason: 'rodilla', priority: 'alta', preferredDays: ['Miércoles', 'viernes'], preferredTime: 'tarde', notes: null }, now)
  assert.equal((await executeAction(db, 'c1', 'u1', w.token, now)).ok, true)
  assert.equal(JSON.stringify(db.t.waiting_list_entries.at(-1).preferred_days), JSON.stringify(['miércoles', 'viernes']))
  const u = await proposeAction(db, 'c1', 'u1', 'propose_waiting_update', { entryId: W, status: 'agendado' }, now)
  assert.equal((await executeAction(db, 'c1', 'u1', u.token, now)).ok, true)
  assert.equal(db.t.waiting_list_entries[0].status, 'agendado')
  assert.match((await proposeAction(db, 'c1', 'u1', 'propose_expense', { amount: 5000, category: 'comida', description: 'x', date: null, notes: null, branch: null }, now)).error, /categoría/)
  const e = await proposeAction(db, 'c1', 'u1', 'propose_expense', { amount: 5000, category: 'insumos', description: 'Gel conductor', date: null, notes: null, branch: null }, now)
  assert.equal((await executeAction(db, 'c1', 'u1', e.token, now)).ok, true)
  assert.equal(db.t.expenses[0].amount, 5000); assert.equal(db.t.expenses[0].date, '2026-12-28'); assert.equal(db.t.expenses[0].clinic_id, 'c1')
  const v = await proposeAction(db, 'c1', 'u1', 'propose_void_payment', { paymentId: PAY1 }, now)
  assert.match(v.summary, /no se borra/)
  assert.equal((await executeAction(db, 'c1', 'u1', v.token, now)).ok, true)
  assert.equal(db.t.payments[0].status, 'anulado')
  assert.match((await proposeAction(db, 'c1', 'u1', 'propose_void_payment', { paymentId: PAY1 }, now)).error, /ya está anulado/)
})
