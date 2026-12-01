export function PageSkeleton() {
  return (<div className="animate-pulse space-y-5" role="status" aria-label="Loading"><div className="h-9 w-56 rounded-md bg-navy/10" />
    <div className="grid gap-4 sm:grid-cols-3">{[0, 1, 2].map((i) => <div key={i} className="h-24 rounded-xl bg-navy/10" />)}</div>
    <div className="space-y-2 rounded-xl bg-white p-4">{[0, 1, 2, 3, 4].map((i) => <div key={i} className="h-5 rounded bg-navy/10" style={{ width: `${95 - i * 9}%` }} />)}</div><span className="sr-only">Loading…</span></div>);
}
