// Dependency-free, server-rendered SVG charts. Each has role="img" + a text summary for screen readers.
type Point = { label: string; value: number };
const nice = (n: number) => { if (n <= 0) return 1; const p = 10 ** Math.floor(Math.log10(n)); const f = n / p; return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * p; };

export function BarChart({ data, title, color = "#102B57", format = (n: number) => String(n) }: { data: Point[]; title: string; color?: string; format?: (n: number) => string }) {
  const W = 560, H = 220, L = 44, B = 28, T = 12, R = 8; const max = nice(Math.max(1, ...data.map((d) => d.value))); const bw = (W - L - R) / Math.max(1, data.length);
  const total = data.reduce((a, d) => a + d.value, 0);
  return (<figure className="rounded-xl bg-white p-4"><figcaption className="mb-1 text-sm font-medium text-navy">{title}</figcaption>
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${title}. ${data.map((d) => `${d.label}: ${format(d.value)}`).join(", ")}`} className="w-full">
      {[0, 0.5, 1].map((t) => { const y = T + (H - T - B) * (1 - t); return <g key={t}><line x1={L} x2={W - R} y1={y} y2={y} stroke="#102B57" strokeOpacity="0.1" /><text x={L - 6} y={y + 4} fontSize="10" textAnchor="end" fill="#475569">{format(Math.round(max * t))}</text></g>; })}
      {data.map((d, i) => { const h = ((H - T - B) * d.value) / max; const x = L + i * bw + bw * 0.15; return (<g key={i}><rect x={x} y={H - B - h} width={bw * 0.7} height={Math.max(h, d.value > 0 ? 1 : 0)} rx="2" fill={color}><title>{`${d.label}: ${format(d.value)}`}</title></rect>
        <text x={x + bw * 0.35} y={H - 10} fontSize="10" textAnchor="middle" fill="#475569">{d.label}</text></g>); })}
    </svg><p className="sr-only">Total {format(total)}</p></figure>);
}

export function HBars({ data, title, format = (n: number) => String(n), color = "#1F6FEB" }: { data: Point[]; title: string; format?: (n: number) => string; color?: string }) {
  const max = Math.max(1, ...data.map((d) => d.value));
  return (<figure className="rounded-xl bg-white p-4"><figcaption className="mb-2 text-sm font-medium text-navy">{title}</figcaption>
    <ul className="space-y-2" aria-label={title}>{data.map((d) => (<li key={d.label} className="text-sm"><div className="flex justify-between"><span className="text-navy/80">{d.label}</span><b className="text-navy">{format(d.value)}</b></div><div className="mt-1 h-2 rounded bg-navy/10"><div className="h-2 rounded" style={{ width: `${(100 * d.value) / max}%`, background: color }} /></div></li>))}</ul></figure>);
}
