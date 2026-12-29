/** Keep the request ID when a response is lost, so retrying a create updates the
 * same record. Successful operations release their IDs for the next creation. */
export function createRetryableCreates(makeId = () => crypto.randomUUID()) {
  const ids = new Map<string, string>()
  const running = new Map<string, Promise<unknown>>()
  return {
    async run<T>(key: string, write: (id: string) => Promise<T>): Promise<T> {
      if (running.has(key)) return running.get(key) as Promise<T>
      const id = ids.get(key) ?? makeId()
      ids.set(key, id)
      const promise = Promise.resolve().then(() => write(id))
      running.set(key, promise)
      try { const result = await promise; ids.delete(key); return result }
      finally { running.delete(key) }
    },
  }
}

export type MutationStep = <T>(key: string, action: () => Promise<T>) => Promise<T>

/** Resume a multi-step submission after a failure without repeating confirmed
 * creates. This is a client retry checkpoint, not a database transaction. */
export function createResumableMutation() {
  let inputKey = ""
  let completed = new Map<string, unknown>()
  return {
    async run<T>(input: unknown, action: (step: MutationStep) => Promise<T>): Promise<T> {
      const key = JSON.stringify(input)
      if (key !== inputKey) { inputKey = key; completed = new Map() }
      const steps = completed
      const step: MutationStep = async (name, write) => {
        if (steps.has(name)) return steps.get(name) as never
        const value = await write()
        steps.set(name, value)
        return value
      }
      const result = await action(step)
      if (completed === steps) { inputKey = ""; completed = new Map() }
      return result
    },
  }
}
