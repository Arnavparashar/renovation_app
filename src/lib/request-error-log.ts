/**
 * One searchable log line for every error Next catches on the server (routes, pages, server actions).
 * Only identifiers go in: the route pattern, the method, the error name and Next's digest. No query string,
 * no headers, no request body and no error message, which can carry a customer's text. The digest matches
 * the "Reference" shown on the error page, so a customer's report leads straight to the log entry.
 */
export interface RequestErrorInfo {
  digest?: string
  name: string
  method: string
  path: string
  route: string
  routeType: string
}

export function describeRequestError(
  err: unknown,
  request: { path: string; method: string },
  context: { routePath: string; routeType: string },
): RequestErrorInfo {
  const e = err as { digest?: unknown; name?: unknown } | null
  return {
    digest: typeof e?.digest === 'string' ? e.digest : undefined,
    name: typeof e?.name === 'string' ? e.name : 'Error',
    method: request.method,
    path: request.path.split('?')[0],
    route: context.routePath,
    routeType: context.routeType,
  }
}
