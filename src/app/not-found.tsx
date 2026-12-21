import type { Metadata } from 'next'
import Link from 'next/link'

export const metadata: Metadata = { title: 'Page not found' }

export default function NotFound() {
  return (
    <main className="mx-auto max-w-xl px-5 py-24 text-center">
      <h1 className="page-title">Page not found</h1>
      <p className="mt-3 text-sm text-stone-600">The page you asked for does not exist or has moved.</p>
      <div className="mt-8 flex justify-center gap-6 text-sm font-medium">
        <Link href="/" className="text-cobalt-600 underline">
          Go to the homepage
        </Link>
        <Link href="/contact" className="text-ink-900 underline">
          Contact us
        </Link>
      </div>
    </main>
  )
}
