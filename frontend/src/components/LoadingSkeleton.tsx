export function SongCardSkeleton() {
  return (
    <div className="rounded-2xl bg-bg-card p-3 animate-pulse">
      <div className="aspect-square w-full rounded-xl bg-bg-input mb-3" />
      <div className="h-4 w-3/4 rounded bg-bg-input mb-2" />
      <div className="h-3 w-1/2 rounded bg-bg-input" />
    </div>
  );
}

export function ListRowSkeleton() {
  return (
    <div className="flex items-center gap-3 rounded-2xl bg-bg-card p-3 animate-pulse">
      <div className="w-12 h-12 rounded-xl bg-bg-input shrink-0" />
      <div className="flex-1 space-y-2">
        <div className="h-4 w-2/3 rounded bg-bg-input" />
        <div className="h-3 w-1/3 rounded bg-bg-input" />
      </div>
    </div>
  );
}
