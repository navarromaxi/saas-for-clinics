const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const ts = require('typescript')
const output = ts.transpileModule(fs.readFileSync(path.join(__dirname, '../lib/clinic-assistant.ts'), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText

function run(script, propose) {
  const calls = []
  const fetch = async (_url, init) => { calls.push(JSON.parse(init.body)); const [name, args] = script.shift(); return { ok: true, json: async () => ({ status: 'completed', output: [{ type: 'function_call', name, call_id: 'c' + calls.length, arguments: JSON.stringify(args) }] }) } }
  const context = { exports: {}, Intl, Date, Set, Map, Promise, Math, Number, String, JSON, Array, Object, Error, AbortSignal, process: { env: { OPENAI_API_KEY: 'k' } }, console, fetch }
  vm.runInNewContext(output, context)
  return context.exports.chat('c1', 'Clínica', '', [{ role: 'user', text: 'registrá la sesión y agendá el 4' }], {}, Date.UTC(2026, 11, 30, 15), propose, true).then((r) => ({ r, calls }))
}
test('un pedido con varias acciones devuelve una propuesta por acción, cada una con su token', async () => {
  const propose = async (name) => ({ ok: true, summary: `Resumen ${name}`, token: `tok-${name}` })
  const { r } = await run([['propose_session', {}], ['propose_appointment', {}], ['reply', { message: 'Preparé las dos.' }]], propose)
  assert.equal(JSON.stringify(r.pendings.map((p) => p.token)), JSON.stringify(['tok-propose_session', 'tok-propose_appointment']))
  assert.equal(r.message, 'Preparé las dos.'); assert.equal(r.lead, true)
})
test('una sola acción sigue funcionando y un error de propuesta se informa al modelo', async () => {
  let n = 0
  const propose = async () => (n++ === 0 ? { ok: false, error: 'Falta la hora' } : { ok: true, summary: 'Resumen', token: 't1' })
  const { r, calls } = await run([['propose_session', {}], ['propose_session', {}], ['reply', { message: 'Listo' }]], propose)
  assert.equal(r.pendings.length, 1); assert.match(JSON.stringify(calls[1].input), /Falta la hora/)
})
test('sin propuestas es una respuesta normal; se frena en 4 propuestas', async () => {
  assert.equal(JSON.stringify((await run([['reply', { message: 'Hola' }]], async () => ({ ok: true, summary: 's', token: 't' }))).r), JSON.stringify({ message: 'Hola' }))
  const { r } = await run(Array.from({ length: 6 }, () => ['propose_session', {}]), async () => ({ ok: true, summary: 's', token: 't' }))
  assert.equal(r.pendings.length, 4)
})
