import { Skeleton } from "@/components/ui/skeleton";

export function ScrapeResultSkeleton({ label = "Fetching and analyzing page…" }: { label?: string }) {
  return (
    <div className="surface overflow-hidden" aria-busy="true" aria-live="polite">
      <div className="relative h-0.5 overflow-hidden bg-muted">
        <div className="progress-bar-indeterminate absolute inset-y-0 w-1/3 bg-primary" />
      </div>

      <div className="border-b px-6 py-5">
        <p className="mb-4 text-xs font-medium text-muted-foreground">{label}</p>
        <div className="flex items-start justify-between gap-4">
          <div className="flex-1 space-y-2">
            <Skeleton className="h-6 w-2/3" />
            <Skeleton className="h-3.5 w-1/3" />
          </div>
          <Skeleton className="h-6 w-24 rounded-md" />
        </div>
        <div className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-5">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className={`rounded-lg border p-3 ${i > 1 ? "hidden sm:block" : ""}`}>
              <Skeleton className="h-3 w-16" />
              <Skeleton className="mt-2 h-5 w-8" />
            </div>
          ))}
        </div>
      </div>

      <div className="flex gap-5 border-b px-6 pt-3">
        {[64, 40, 44, 52, 48, 56, 68].map((w, i) => (
          <Skeleton key={i} className="mb-3 h-4" style={{ width: w }} />
        ))}
      </div>

      <div className="space-y-4 p-6">
        <div className="space-y-2.5 rounded-lg border p-5">
          <Skeleton className="h-4 w-28" />
          <Skeleton className="h-3.5 w-full" />
          <Skeleton className="h-3.5 w-5/6" />
          <Skeleton className="h-3.5 w-2/3" />
        </div>
        <div className="rounded-lg border">
          {[1, 2, 3].map((i) => (
            <div key={i} className="flex gap-4 border-b px-5 py-3.5 last:border-0">
              <Skeleton className="h-3.5 w-20 shrink-0" />
              <Skeleton className={`h-3.5 ${i === 2 ? "w-40" : "w-full"}`} />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
