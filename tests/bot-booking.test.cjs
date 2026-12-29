const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const ts = require('typescript')
const crypto = require('node:crypto')

function compile(relative, imports, extra = {}) {
  const source = fs.readFileSync(path.join(__dirname, '..', relative), 'utf8')
  const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText
  const context = { exports: {}, Buffer, Date, Intl, Error, Math, Number, String, Array, Object, JSON, Promise, Set, Map, ...extra, require(name) { if (name in imports) return imports[name]; throw new Error(`Unexpected import ${name}`) } }
  vm.runInNewContext(code, context)
  return context.exports
}
const helper = compile('lib/bot-connector.ts', { 'node:crypto': crypto })
const slots = compile('lib/online-booking.ts', {})
const { botBooking } = compile('lib/bot-booking.ts', { 'node:crypto': crypto, '@/lib/bot-connector': helper, '@/lib/online-booking': slots })

const C = '11111111-1111-4111-8111-111111111111', B = '33333333-3333-4333-8333-333333333333'
const PAT = '44444444-4444-4444-8444-444444444444', A1 = '55555555-5555-4555-8555-555555555555', A2 = '66666666-6666-4666-8666-666666666666'
// 2026-12-28 es lunes. Hoy en la prueba: lunes 28/12 a las 12:00 (Montevideo).
const now = new Date(Date.UTC(2026, 11, 28, 15, 0))
function makeDb(over = {}) {
  const t = {
    clinics: [{ id: C, subscription_plan: 'premium' }],
    clinic_bot_settings: [{ clinic_id: C, enabled: true, allow_booking: true, auto_confirm: false }],
    clinic_branches: [{ id: B, clinic_id: C, name: 'Centro', is_active: true, online_booking_enabled: true, online_booking_slot_interval_minutes: 60, online_booking_capacity: 1,
      schedule: { lunes: { enabled: true, start: '08:00', end: '18:00' }, martes: { enabled: true, start: '08:00', end: '18:00' } } }],
    patients: [{ id: PAT, clinic_id: C, first_name: 'Ana', last_name: 'Pérez', phone: '099 123 456' }],
    appointments: [{ id: A1, clinic_id: C, branch_id: B, patient_id: PAT, date: '2026-12-29', start_time: '10:00:00', end_time: '11:00:00', status: 'programado', requester_phone: null }],
    waiting_list_entries: [], ...over,
  }
  const db = { t, from(name) {
    const rows = (t[name] ??= []); const filters = []; let op = null, patch = null, ins = null, lo = 0, hi = Infinity
    const apply = () => rows.filter((r) => filters.every(([k, v, kind]) => kind === 'gte' ? r[k] >= v : r[k] === v))
    const q = {
      select: () => q, order: () => q, range: (a, b) => { lo = a; hi = b; return q },
      eq: (k, v) => { filters.push([k, v]); return q }, gte: (k, v) => { filters.push([k, v, 'gte']); return q },
      insert: (row) => { op = 'insert'; ins = row; return q }, update: (p) => { op = 'update'; patch = p; return q },
      maybeSingle: () => Promise.resolve({ data: apply()[0] ?? null, error: null }),
      then: (f) => {
        if (op === 'insert') { if (rows.some((r) => r.id === ins.id)) return f({ data: null, error: { code: '23505' } }); rows.push({ ...ins }); return f({ data: null, error: null }) }
        if (op === 'update') { apply().forEach((r) => Object.assign(r, patch)); return f({ data: null, error: null }) }
        return f({ data: apply().slice(lo, hi + 1), error: null })
      },
    }
    return q
  } }
  return db
}
const req = (operation, args, extra = {}) => ({ operation, phone: '+59899123456', args, key: 'm1', ...extra })
const code = async (p) => { try { await p; return 'ok' } catch (e) { return e.code ?? e.message } }

test('disponibilidad: usa el horario y el cupo de la sucursal y no ofrece horas pasadas ni ocupadas', async () => {
  const db = makeDb()
  const today = await botBooking(db, C, req('availability', { branchId: B, date: '2026-12-28' }), now)
  assert.equal(today.slots[0].startTime, '13:00', 'hoy son las 12:00: solo lo que viene después')
  const tue = await botBooking(db, C, req('availability', { branchId: B, date: '2026-12-29' }), now)
  assert.ok(!tue.slots.some((s) => s.startTime === '10:00'), 'el de las 10 ya está ocupado (cupo 1)')
  assert.ok(tue.slots.some((s) => s.startTime === '09:00'))
  assert.equal(await code(botBooking(db, C, req('availability', { branchId: B, date: '2026-12-01' }), now)), 'invalid_date')
  assert.equal(await code(botBooking(db, C, req('availability', { branchId: B, date: '2027-06-01' }), now)), 'invalid_date')
  assert.equal(await code(botBooking(db, C, req('availability', { branchId: B, date: '2026-12-30' }), now)), 'ok', 'miércoles sin horario: devuelve vacío')
  assert.equal((await botBooking(db, C, req('availability', { branchId: B, date: '2026-12-30' }), now)).slots.length, 0)
})

test('agendar: paciente conocido queda pendiente de confirmación; reintento no duplica; no pisa un horario ocupado', async () => {
  const db = makeDb()
  const r = await botBooking(db, C, req('book', { branchId: B, date: '2026-12-29', startTime: '09:00', endTime: '10:00' }), now)
  assert.equal(r.confirmed, false); assert.equal(r.appointment.status, 'pendiente_confirmacion')
  const row = db.t.appointments.at(-1)
  assert.equal(row.patient_id, PAT); assert.equal(row.clinic_id, C); assert.equal(row.professional_name, null); assert.equal(row.notes, 'Reservado por WhatsApp')
  const again = await botBooking(db, C, req('book', { branchId: B, date: '2026-12-29', startTime: '09:00', endTime: '10:00' }), now)
  assert.equal(again.repeated, true); assert.equal(db.t.appointments.length, 2)
  assert.equal(await code(botBooking(db, C, req('book', { branchId: B, date: '2026-12-29', startTime: '10:00', endTime: '11:00' }, { key: 'm2' }), now)), 'slot_unavailable')
  assert.equal(await code(botBooking(db, C, req('book', { branchId: B, date: '2026-12-29', startTime: '09:30', endTime: '10:30' }, { key: 'm3' }), now)), 'slot_unavailable', 'solo horarios exactos de la grilla')
})

test('agendar: con auto_confirm queda programado y sincroniza Google; persona nueva necesita nombre; límite de turnos abiertos', async () => {
  const db = makeDb({ clinic_bot_settings: [{ clinic_id: C, enabled: true, allow_booking: true, auto_confirm: true }] })
  const calls = []
  const r = await botBooking(db, C, req('book', { branchId: B, date: '2026-12-29', startTime: '09:00', endTime: '10:00' }), now, { syncGoogle: async (id, a) => { calls.push(a); return 'synced' } })
  assert.equal(r.confirmed, true); assert.equal(db.t.appointments.at(-1).status, 'programado'); assert.equal(JSON.stringify(calls), '["upsert"]')
  const nuevo = { phone: '+59898777666', key: 'n1' }
  assert.equal(await code(botBooking(db, C, { operation: 'book', ...nuevo, args: { branchId: B, date: '2026-12-29', startTime: '14:00', endTime: '15:00' } }, now)), 'name_required')
  await botBooking(db, C, { operation: 'book', ...nuevo, args: { branchId: B, date: '2026-12-29', startTime: '14:00', endTime: '15:00', name: 'Juan Gómez' } }, now)
  const row = db.t.appointments.at(-1)
  assert.equal(row.patient_id, null); assert.equal(row.requester_first_name, 'Juan'); assert.equal(row.requester_last_name, 'Gómez'); assert.equal(row.requester_phone, '59898777666')
  const full = makeDb()
  for (let i = 0; i < 2; i++) await botBooking(full, C, req('book', { branchId: B, date: '2026-12-29', startTime: `1${i + 2}:00`, endTime: `1${i + 3}:00` }, { key: 'k' + i }), now)
  assert.equal(await code(botBooking(full, C, req('book', { branchId: B, date: '2026-12-29', startTime: '16:00', endTime: '17:00' }, { key: 'k9' }), now)), 'too_many_open_appointments')
})

test('cancelar y mover: solo turnos propios; no toca los de otra persona ni de otra clínica', async () => {
  const other = { id: A2, clinic_id: C, branch_id: B, patient_id: null, requester_phone: '59898000000', date: '2026-12-29', start_time: '15:00:00', end_time: '16:00:00', status: 'programado' }
  const db = makeDb(); db.t.appointments.push(other)
  const mine = await botBooking(db, C, req('my_appointments', {}), now)
  assert.equal(mine.appointments.length, 1); assert.equal(mine.appointments[0].id, A1)
  assert.equal(await code(botBooking(db, C, req('cancel', { appointmentId: A2 }), now)), 'appointment_not_found')
  assert.equal(await code(botBooking(db, C, req('move', { appointmentId: A2, date: '2026-12-29', startTime: '09:00', endTime: '10:00' }), now)), 'appointment_not_found')
  const calls = []
  const mv = await botBooking(db, C, req('move', { appointmentId: A1, date: '2026-12-29', startTime: '10:00', endTime: '11:00' }), now, { syncGoogle: async (id, a) => { calls.push(a); return 'synced' } })
  assert.equal(mv.appointment.startTime, '10:00', 'puede quedarse en su mismo horario: no choca consigo mismo')
  const mv2 = await botBooking(db, C, req('move', { appointmentId: A1, date: '2026-12-29', startTime: '11:00', endTime: '12:00' }), now, { syncGoogle: async (id, a) => { calls.push(a); return 'synced' } })
  assert.equal(db.t.appointments[0].start_time, '11:00'); assert.equal(JSON.stringify(calls), '["upsert","upsert"]')
  assert.equal(await code(botBooking(db, C, req('move', { appointmentId: A1, date: '2026-12-29', startTime: '15:00', endTime: '16:00' }), now)), 'slot_unavailable')
  await botBooking(db, C, req('cancel', { appointmentId: A1 }), now)
  assert.equal(db.t.appointments[0].status, 'cancelado'); assert.equal(db.t.appointments[1].status, 'programado')
  assert.equal(await code(botBooking(db, C, req('cancel', { appointmentId: A1 }), now)), 'appointment_not_found')
})

test('lista de espera, celular inválido y celular compartido', async () => {
  const db = makeDb()
  await botBooking(db, C, req('waitlist', { reason: 'dolor de rodilla', days: ['Miércoles', 'viernes'], time: 'tarde' }), now)
  const w = db.t.waiting_list_entries[0]
  assert.equal(w.patient_id, PAT); assert.equal(JSON.stringify(w.preferred_days), JSON.stringify(['miércoles', 'viernes']))
  assert.equal(await code(botBooking(db, C, req('waitlist', { reason: 'x', days: [] }, { key: 'w2' }), now)), 'days_required')
  assert.equal(await code(botBooking(db, C, { operation: 'my_appointments', phone: 'abc', args: {} }, now)), 'invalid_phone')
  const shared = makeDb({ patients: [{ id: PAT, clinic_id: C, phone: '099 123 456' }, { id: A2, clinic_id: C, phone: '+59899123456' }] })
  assert.equal(await code(botBooking(shared, C, req('my_appointments', {}), now)), 'ambiguous_patient')
  assert.equal(await code(botBooking(makeDb(), C, req('hackear', {}), now)), 'unknown_operation')
})
