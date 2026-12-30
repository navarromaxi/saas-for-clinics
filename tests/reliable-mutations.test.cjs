const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const ts = require('typescript')
const { webcrypto } = require('node:crypto')

function load(relative, stubs = {}) {
  const filename = path.resolve(__dirname, '..', relative)
  const code = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
  }).outputText
  const exports = {}
  vm.runInNewContext(code, { exports, console, crypto: webcrypto, require(name) {
    if (name in stubs) return stubs[name]
    if (name.startsWith('@/')) return load(name.slice(2) + '.ts', stubs)
    if (name.startsWith('.')) return load(path.relative(path.resolve(__dirname, '..'), path.resolve(path.dirname(filename), name + '.ts')), stubs)
    return require(name)
  } }, { filename })
  return exports
}

const { createRetryableCreates, createResumableMutation } = load('lib/retryable-mutation.ts')
const { assertPersistedId } = load('lib/mutation-feedback.ts')
const uuid = '9c292e06-1d7b-40c9-8123-7edc3e895011'

function storeAction(name, values) {
  const lib = path.resolve(__dirname, '../lib')
  const sources = ['store.tsx', ...fs.readdirSync(path.join(lib, 'clinic-store')).map(file => `clinic-store/${file}`)]
  let callback
  let file
  function visit(node) {
    if (ts.isVariableDeclaration(node) && node.name.getText(file) === name) callback = node.initializer.arguments[0]
    ts.forEachChild(node, visit)
  }
  for (const relative of sources) {
    file = ts.createSourceFile(relative, fs.readFileSync(path.join(lib, relative), 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)
    visit(file)
    if (callback) break
  }
  assert.ok(callback, name)
  const code = ts.transpileModule(`const action = ${callback.getText(file)}; action`, {
    compilerOptions: { target: ts.ScriptTarget.ES2022 },
  }).outputText
  return vm.runInNewContext(code, {
    supabaseEnabled: true, clinic: { id: 'clinic' }, assertPersistedId,
    pendingCreates: { current: createRetryableCreates(() => uuid) }, ...values,
  })
}

test('patient creation publishes only the confirmed server record', async () => {
  let resolve
  let patients = []
  const remote = new Promise(done => { resolve = done })
  const add = storeAction('addPatient', {
    createPatientInSupabase: () => remote,
    setPatients: update => { patients = update(patients) },
  })
  const pending = add({ firstName: 'Ana' })
  assert.equal(patients.length, 0)
  resolve({ id: uuid, firstName: 'Ana' })
  assert.equal((await pending).id, uuid)
  assert.equal(patients.length, 1)
})

for (const [name, adapter, setter, args] of [
  ['addSession', 'createSessionInSupabase', 'setSessions', [{}]],
  ['addPayment', 'createPaymentInSupabase', 'setPayments', [{}]],
  ['updatePatient', 'updatePatientInSupabase', 'setPatients', [uuid, { firstName: 'Ana' }]],
  ['deletePayment', 'deletePaymentInSupabase', 'setPayments', [uuid]],
]) {
  test(`${name} propagates failure without changing local records`, async () => {
    let commits = 0
    const action = storeAction(name, {
      [adapter]: async () => { throw new Error('connection lost') },
      [setter]: () => { commits++ },
    })
    await assert.rejects(action(...args), /connection lost/)
    assert.equal(commits, 0)
  })
}

test('local-only IDs cannot silently succeed against the server', async () => {
  let called = false
  const update = storeAction('updatePatient', {
    updatePatientInSupabase: async () => { called = true },
    setPatients: () => { called = true },
  })
  await assert.rejects(update('pat-local', {}))
  assert.equal(called, false)
})

test('a lost create response retains its ID and concurrent retries share one write', async () => {
  let nextId = 0
  const retry = createRetryableCreates(() => String(++nextId))
  const ids = []
  await assert.rejects(retry.run('patient', async id => { ids.push(id); throw Error('lost response') }))
  let finish
  const write = id => { ids.push(id); return new Promise(resolve => { finish = () => resolve(id) }) }
  const first = retry.run('patient', write)
  const second = retry.run('patient', write)
  await Promise.resolve()
  finish()
  assert.deepEqual(await Promise.all([first, second]), ['1', '1'])
  assert.deepEqual(ids, ['1', '1'])
  assert.equal(await retry.run('patient', async id => id), '2')
})

test('a composite save resumes after the failed step without duplicating its session or charge', async () => {
  const workflow = createResumableMutation()
  let sessions = 0, charges = 0, attempts = 0
  const save = () => workflow.run({ patient: uuid }, async step => {
    await step('session', async () => ++sessions)
    await step('charge', async () => ++charges)
    await step('link', async () => { if (++attempts === 1) throw Error('link failed') })
  })
  await assert.rejects(save(), /link failed/)
  await save()
  assert.equal(sessions, 1)
  assert.equal(charges, 1)
  await save()
  assert.equal(sessions, 2)
})

function uiStubs(errors) {
  return {
    react: { useRef: value => ({ current: value }), useState: value => [value, () => {}] },
    'react/jsx-runtime': { jsx: (type, props) => ({ type, props }), jsxs: (type, props) => ({ type, props }) },
    sonner: { toast: { error: message => errors.push(message) } },
    '@/components/ui/button': { Button: 'button' },
  }
}

for (const kind of ['form', 'button']) {
  test(`${kind} blocks double submission and presents failures without an unhandled rejection`, async () => {
    const errors = []
    let reject, count = 0
    const submit = () => { count++; return new Promise((_, fail) => { reject = fail }) }
    const stubs = uiStubs(errors)
    const element = kind === 'form'
      ? load('components/shared/async-form.tsx', stubs).AsyncForm({ onSubmit: submit, children: 'data' })
      : load('components/shared/async-button.tsx', stubs).Button({ onClick: submit, children: 'save' })
    const handler = element.props[kind === 'form' ? 'onSubmit' : 'onClick']
    const first = handler({ preventDefault() {} })
    await handler({ preventDefault() {} })
    assert.equal(count, 1)
    reject(Error('save failed'))
    await first
    assert.equal(errors.length, 1)
    const retry = handler({ preventDefault() {} })
    assert.equal(count, 2)
    reject(Error('save failed again'))
    await retry
  })
}

test('document replacement never deletes old references if saving new ones fails', async () => {
  const calls = []
  const query = {
    select() { return this }, eq() { return this },
    then(resolve) { return Promise.resolve({ data: [{ id: uuid, url: 'old.pdf' }], error: null }).then(resolve) },
    upsert() { calls.push('upsert'); return Promise.resolve({ error: Error('write failed') }) },
    delete() { calls.push('delete'); return this },
  }
  const { replaceDocuments } = load('lib/supabase/replace-documents.ts', {
    './client': { getSupabaseClient: () => ({ from: () => query }) },
    './storage': { isStoragePath: () => true, deleteDocumentFromStorage: async () => calls.push('storage-delete') },
  })
  await assert.rejects(replaceDocuments('patient_documents', 'patient_id', 'clinic', uuid, [{ name: 'new', url: 'new.pdf', type: 'pdf' }]), /write failed/)
  assert.deepEqual(calls, ['upsert'])
})
