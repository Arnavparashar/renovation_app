/**
 * Minimal in-memory stand-in for the Supabase JS client, for route-handler unit tests.
 * Every query is recorded (table, operation, payload, filters) and answered by a responder function,
 * so tests can both script results and assert exactly what was written. Never talks to a database.
 */

/** `rpc` calls are recorded with the function name as `table` and the arguments as `payload`. */
export type Op = 'select' | 'insert' | 'update' | 'upsert' | 'delete' | 'rpc'

export interface Call {
  table: string
  op: Op
  payload?: any
  /** Column list passed to the last `select(...)`, when one was given. */
  columns?: string
  filters: Array<[kind: string, column: string, value: unknown]>
}

export type Responder = (call: Call) => { data?: unknown; error?: unknown } | undefined | void

export function fakeSupabase(
  responder: Responder,
  user: { id: string; email?: string } | null = { id: 'user-1' },
  /** Authenticator Assurance Level of the fake session (aal2 = MFA verified). */
  aal: 'aal1' | 'aal2' = 'aal1',
) {
  const calls: Call[] = []

  const from = (table: string) => {
    const call: Call = { table, op: 'select', filters: [] }
    const builder: any = {
      // select() after insert/update/delete only shapes the returned columns, so it keeps the op
      select: (columns?: string) => ((call.columns = columns), builder),
      insert: (payload: unknown) => ((call.op = 'insert'), (call.payload = payload), builder),
      update: (payload: unknown) => ((call.op = 'update'), (call.payload = payload), builder),
      upsert: (payload: unknown) => ((call.op = 'upsert'), (call.payload = payload), builder),
      delete: () => ((call.op = 'delete'), builder),
      eq: (column: string, value: unknown) => (call.filters.push(['eq', column, value]), builder),
      in: (column: string, value: unknown) => (call.filters.push(['in', column, value]), builder),
      order: () => builder,
      limit: () => builder,
      range: () => builder,
      is: (column: string, value: unknown) => (call.filters.push(['is', column, value]), builder),
      neq: (column: string, value: unknown) => (call.filters.push(['neq', column, value]), builder),
      single: () => builder,
      maybeSingle: () => builder,
      then: (resolve: (v: unknown) => unknown, reject: (e: unknown) => unknown) => {
        calls.push(call)
        const r = responder(call) ?? {}
        return Promise.resolve({ data: r.data ?? null, error: r.error ?? null }).then(resolve, reject)
      },
    }
    return builder
  }

  const rpc = (fn: string, args?: unknown) => {
    const call: Call = { table: fn, op: 'rpc', payload: args, filters: [] }
    return {
      then: (resolve: (v: unknown) => unknown, reject: (e: unknown) => unknown) => {
        calls.push(call)
        const r = responder(call) ?? {}
        return Promise.resolve({ data: r.data ?? null, error: r.error ?? null }).then(resolve, reject)
      },
    }
  }

  const client = {
    from,
    rpc,
    auth: {
      getUser: async () => ({ data: { user } }),
      admin: { getUserById: async () => ({ data: { user } }) },
      mfa: { getAuthenticatorAssuranceLevel: async () => ({ data: { currentLevel: user ? aal : null } }) },
    },
  }

  /** Calls matching a table (and optionally an op). */
  const where = (table: string, op?: Op) => calls.filter((c) => c.table === table && (!op || c.op === op))
  const filterValue = (c: Call, kind: string, column: string) =>
    c.filters.find(([k, col]) => k === kind && col === column)?.[2]

  return { client: client as any, calls, where, filterValue }
}
