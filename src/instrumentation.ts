import { describeRequestError } from '@/lib/request-error-log'

/** Next calls this for every uncaught server error. See request-error-log.ts for what is (not) logged. */
export function onRequestError(
  err: unknown,
  request: { path: string; method: string },
  context: { routePath: string; routeType: string },
) {
  console.error('[request-error]', JSON.stringify(describeRequestError(err, request, context)))
}
