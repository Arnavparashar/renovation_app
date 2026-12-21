'use client'

/** Last resort: the root layout itself failed, so this renders its own document without app styles. */
export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="en">
      <body style={{ fontFamily: 'system-ui, sans-serif', textAlign: 'center', padding: '6rem 1.25rem' }}>
        <h1>Something went wrong</h1>
        <p>We could not load Renozo. Please try again.</p>
        <button type="button" onClick={reset}>
          Try again
        </button>
      </body>
    </html>
  )
}
