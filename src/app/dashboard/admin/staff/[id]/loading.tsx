import { Skeleton, SkeletonText } from "@/components/ui/Skeleton";

export default function StaffDetailLoading() {
  return (
    <div className="dash-stack" aria-busy="true" aria-label="Loading staff">
      <Skeleton className="h-4 w-28" />
      <div className="soft-panel space-y-3 rounded-[var(--radius-xl)] border border-[var(--line)] p-4">
        <div className="flex items-center gap-3">
          <Skeleton className="h-16 w-16 rounded-2xl" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-7 w-48" />
            <Skeleton className="h-4 w-64" />
          </div>
        </div>
        <SkeletonText lines={2} />
      </div>
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-24 w-full rounded-[var(--radius-lg)]" />
        ))}
      </div>
      <Skeleton className="h-64 w-full rounded-[var(--radius-xl)]" />
    </div>
  );
}
