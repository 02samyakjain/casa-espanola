import Link from "next/link";
export const PAGE_SIZE = 25;
export const pageParam = (v: string | undefined) => Math.max(1, Math.min(10000, parseInt(v ?? "1", 10) || 1));
export const range = (page: number) => [(page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1] as const;
export function Pagination({ page, total, base, params = {} }: { page: number; total: number; base: string; params?: Record<string, string | undefined> }) {
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE)); if (pages <= 1) return null;
  const href = (p: number) => { const q = new URLSearchParams(Object.entries(params).filter(([, v]) => v) as [string, string][]); q.set("page", String(p)); return `${base}?${q}`; };
  return (<nav className="mt-4 flex items-center justify-between text-sm" aria-label="Pagination"><span className="text-navy/60">Page {page} of {pages} · {total} records</span>
    <span className="flex gap-3">{page > 1 && <Link className="text-brand underline" href={href(page - 1)}>Previous</Link>}{page < pages && <Link className="text-brand underline" href={href(page + 1)}>Next</Link>}</span></nav>);
}
