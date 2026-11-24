import { Skeleton } from '@/components/ui/shared'

/**
 * Shown by the portal `loading.tsx` files while the next page renders on the server, so a sidebar
 * click gives instant feedback (the sidebar and top bar stay; only the content area swaps).
 */
export function PortalPageSkeleton() {
  return (
    <div role="status" aria-live="polite" className="p-6 lg:p-8 max-w-5xl space-y-6">
      <span className="sr-only">Loading…</span>
      <div className="space-y-2">
        <Skeleton className="h-7 w-56" />
        <Skeleton className="h-4 w-80 max-w-full" />
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Skeleton className="h-24" />
        <Skeleton className="h-24" />
        <Skeleton className="h-24" />
      </div>
      <div className="space-y-3">
        <Skeleton className="h-20" />
        <Skeleton className="h-20" />
        <Skeleton className="h-20" />
      </div>
    </div>
  )
}
