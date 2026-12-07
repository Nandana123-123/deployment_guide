export function Skeleton({ className = "" }: { className?: string }) {
  return <div className={`animate-pulse rounded-md bg-white/10 ${className}`} />;
}

export function CardSkeleton() {
  return (
    <div className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-4">
      <Skeleton className="h-4 w-32" />
      <Skeleton className="mt-3 h-8 w-20" />
    </div>
  );
}