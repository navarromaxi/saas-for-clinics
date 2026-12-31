const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const ts = require('typescript')
const source = fs.readFileSync(path.join(__dirname, '../lib/clinic-voice-notes.ts'), 'utf8')
const module_ = { exports: {} }
new Function('exports', 'require', 'module', 'process', 'FormData', 'AbortSignal', 'Date', 'Promise', 'Math', 'String', 'Number', 'Object', 'Error', ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText)(module_.exports, require, module_, process, FormData, AbortSignal, Date, Promise, Math, String, Number, Object, Error)
const v = module_.exports
const C = 'c1', U = 'u1', P = '11111111-1111-4111-8111-111111111111', NOTE = '22222222-2222-4222-8222-222222222222'
const NOW = Date.parse('2026-12-31T12:00:00Z')

function fakeDb({ rows = [], patients = [{ id: P, clinic_id: C }], uploadError = null, insertError = null } = {}) {
  const files = new Map(), removed = []
  const table = (name) => {
    let list = name === 'patients' ? patients : rows; const f = []; let op = null, patch = null
    const q = {
      select: () => q, eq: (k, val) => { f.push((r) => r[k] === val); return q }, lt: (k, val) => { f.push((r) => r[k] < val); return q },
      is: (k, val) => { f.push((r) => (r[k] ?? null) === val); return q }, order: () => q, limit: () => q,
      insert: (r) => { if (insertError) return Promise.resolve({ error: insertError }); rows.push({ ...r }); return Promise.resolve({ error: null }) },
      update: (p) => { op = 'update'; patch = p; return q }, delete: () => { op = 'delete'; return q },
      maybeSingle: async () => ({ data: list.filter((r) => f.every((g) => g(r)))[0] ?? null, error: null }),
      then: (res) => {
        const hit = list.filter((r) => f.every((g) => g(r)))
        if (op === 'update') hit.forEach((r) => Object.assign(r, patch)); if (op === 'delete') hit.forEach((r) => rows.splice(rows.indexOf(r), 1))
        res(op ? { error: null } : { data: hit, error: null })
      },
    }
    return q
  }
  return { rows, files, removed, from: table, storage: { from: () => ({
    upload: async (p, b) => { if (uploadError) return { error: uploadError }; files.set(p, b); return { error: null } },
    remove: async (ps) => { ps.forEach((p) => { files.delete(p); removed.push(p) }); return { error: null } },
    createSignedUrl: async (p) => ({ data: { signedUrl: `https://signed/${p}` } }) }) } }
}

test('audioKind acepta formatos de navegador (con codecs) y rechaza el resto', () => {
  assert.equal(v.audioKind('audio/webm;codecs=opus').ext, 'webm'); assert.equal(v.audioKind('audio/mp4').ext, 'm4a')
  assert.equal(v.audioKind('video/mp4'), null); assert.equal(v.audioKind(undefined), null)
})
test('transcribeAudio manda el audio a OpenAI en español y devuelve el texto', async () => {
  let seen
  const text = await v.transcribeAudio(new Blob([new Uint8Array(10)]), 'nota.webm', 'k', async (url, init) => { seen = { url, init }; return { ok: true, json: async () => ({ text: '  El paciente refiere dolor lumbar.  ' }) } })
  assert.equal(text, 'El paciente refiere dolor lumbar.')
  assert.equal(seen.url, 'https://api.openai.com/v1/audio/transcriptions'); assert.equal(seen.init.body.get('language'), 'es'); assert.match(seen.init.headers.authorization, /^Bearer k$/)
  await assert.rejects(v.transcribeAudio(new Blob(['x']), 'n.webm', 'k', async () => ({ ok: false, status: 500 })), /transcribe_http_500/)
  await assert.rejects(v.transcribeAudio(new Blob(['x']), 'n.webm', 'k', async () => ({ ok: true, json: async () => ({ text: '  ' }) })), /transcribe_empty/)
})
test('borrador: guarda el audio en el bucket de la clínica y vence a las 24 h', async () => {
  const db = fakeDb()
  const { id } = await v.createDraft(db, C, U, { audio: new ArrayBuffer(10), mime: 'audio/webm', ext: 'webm', seconds: 61, transcript: 'hola' }, NOW)
  assert.equal(db.rows.length, 1); assert.equal(db.rows[0].status, 'draft'); assert.equal(db.rows[0].audio_expires_at, '2027-01-01T12:00:00.000Z')
  assert.ok([...db.files.keys()][0].startsWith(`${C}/${id}.`))
})
test('borrador: si falla la base se borra el audio subido', async () => {
  const db = fakeDb({ insertError: { code: 'x' } })
  await assert.rejects(v.createDraft(db, C, U, { audio: new ArrayBuffer(10), mime: 'audio/webm', ext: 'webm', seconds: 5, transcript: 'x' }, NOW), /db_insert/)
  assert.equal(db.files.size, 0)
})
const draft = () => ({ id: NOTE, clinic_id: C, created_by: U, status: 'draft', transcript: 'borrador', audio_path: `${C}/${NOTE}.webm`, audio_expires_at: '2027-01-01T12:00:00.000Z', audio_deleted_at: null, patient_id: null })
test('guardar: asocia al paciente, usa el texto corregido y extiende el audio a 30 días', async () => {
  const db = fakeDb({ rows: [draft()] })
  const r = await v.saveVoiceNote(db, C, U, { id: NOTE, patientId: P, transcript: '  Texto corregido  ' }, NOW)
  assert.equal(r.ok, true)
  assert.deepEqual([db.rows[0].status, db.rows[0].patient_id, db.rows[0].transcript, db.rows[0].audio_expires_at], ['saved', P, 'Texto corregido', '2027-01-30T12:00:00.000Z'])
})
test('guardar: rechaza datos inválidos, otro usuario, paciente ajeno y nota ya guardada', async () => {
  const bad = async (over, opts) => (await v.saveVoiceNote(fakeDb(opts ?? { rows: [draft()] }), C, over.user ?? U, { id: NOTE, patientId: P, transcript: 'x', ...over }, NOW)).ok
  assert.equal(await bad({ id: 'x' }), false); assert.equal(await bad({ patientId: null }), false); assert.equal(await bad({ transcript: '   ' }), false)
  assert.equal(await bad({ transcript: 'a'.repeat(20001) }), false); assert.equal(await bad({ user: 'otro' }), false)
  assert.equal(await bad({}, { rows: [draft()], patients: [] }), false); assert.equal(await bad({}, { rows: [{ ...draft(), status: 'saved' }] }), false)
})
test('listar: devuelve solo las guardadas, con enlace al audio solo si no venció', async () => {
  const saved = (id, over) => ({ ...draft(), id, status: 'saved', patient_id: P, transcript: `t${id}`, saved_at: '2026-12-30T00:00:00Z', ...over })
  const db = fakeDb({ rows: [saved('a'), saved('b', { audio_expires_at: '2026-12-01T00:00:00Z' }), saved('c', { audio_path: null, audio_deleted_at: '2026-12-02T00:00:00Z' }), draft()] })
  const out = await v.listVoiceNotes(db, C, P, NOW)
  assert.equal(out.length, 3); assert.match(out[0].audioUrl, /signed/); assert.equal(out[1].audioUrl, null); assert.equal(out[2].audioUrl, null)
  assert.deepEqual(await v.listVoiceNotes(db, C, 'no-uuid', NOW), [])
})
test('limpieza: borra audios vencidos conservando el texto, y borra los borradores vencidos', async () => {
  const old = '2026-12-01T00:00:00.000Z'
  const db = fakeDb({ rows: [{ ...draft(), id: 'd', audio_expires_at: old, audio_path: 'p/d.webm' }, { ...draft(), id: 's', status: 'saved', audio_expires_at: old, audio_path: 'p/s.webm', transcript: 'queda' }, { ...draft(), id: 'ok' }] })
  db.files.set('p/d.webm', 1); db.files.set('p/s.webm', 1)
  assert.equal(await v.purgeVoiceAudio(db, NOW), 2)
  assert.deepEqual(db.removed.sort(), ['p/d.webm', 'p/s.webm'])
  assert.deepEqual(db.rows.map((r) => r.id).sort(), ['ok', 's'])
  const s = db.rows.find((r) => r.id === 's'); assert.equal(s.transcript, 'queda'); assert.equal(s.audio_path, null); assert.ok(s.audio_deleted_at)
  assert.equal(await v.purgeVoiceAudio(db, NOW), 0)
})
test('nota como sesión: crea la sesión de hoy con el texto en notas; usa la sucursal si hay una sola', async () => {
  const made = []
  const mk = (branches, fail = false) => ({ from: (t) => t === 'branches'
    ? { select: () => ({ eq: () => ({ limit: async () => ({ data: branches, error: null }) }) }) }
    : { insert: async (r) => { if (fail) return { error: { code: 'x' } }; made.push(r); return { error: null } } } })
  assert.equal(await v.createSessionFromNote(mk([{ id: 'b1' }]), C, P, '  Lumbalgia, masaje.  ', NOW), true)
  assert.deepEqual([made[0].branch_id, made[0].patient_id, made[0].date, made[0].duration, made[0].notes, made[0].clinic_id], ['b1', P, '2026-12-31', 60, 'Lumbalgia, masaje.', C])
  await v.createSessionFromNote(mk([{ id: 'b1' }, { id: 'b2' }]), C, P, 'x', NOW)
  assert.equal(made[1].branch_id, null)
  assert.equal(await v.createSessionFromNote(mk([], true), C, P, 'x', NOW), false)
})
