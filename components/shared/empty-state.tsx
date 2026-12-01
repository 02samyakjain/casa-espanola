export const EmptyState = ({ title, hint }: { title: string; hint?: string }) => (
  <div className="rounded-xl border border-dashed border-navy/20 bg-white p-10 text-center"><div className="font-medium text-navy">{title}</div>{hint && <div className="mt-1 text-sm text-navy/60">{hint}</div>}</div>
);
