'use client'

import { useEffect } from 'react'
import Link from 'next/link'

/** Shown when a page throws while rendering. The digest matches the entry in the server logs. */
export default function Error({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error('[page-error]', error.digest ?? error.name)
  }, [error])

  return (
    <main className="mx-auto max-w-xl px-5 py-24 text-center">
      <h1 className="page-title">Something went wrong</h1>
      <p className="mt-3 text-sm text-stone-600">We could not load this page. Please try again.</p>
      {error.digest && <p className="mt-2 font-mono text-xs text-stone-500">Reference: {error.digest}</p>}
      <div className="mt-8 flex justify-center gap-6 text-sm font-medium">
        <button type="button" onClick={reset} className="text-cobalt-600 underline">
          Try again
        </button>
        <Link href="/" className="text-ink-900 underline">
          Go to the homepage
        </Link>
      </div>
    </main>
  )
}
