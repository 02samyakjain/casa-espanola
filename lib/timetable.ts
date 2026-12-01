export function parseTimetable(text: string): { day: string; start: string; end: string }[] | string {
  const out: { day: string; start: string; end: string }[] = [];
  for (const line of text.split("\n").map((l) => l.trim()).filter(Boolean)) {
    const m = line.match(/^(Mon|Tue|Wed|Thu|Fri|Sat|Sun)\s+(\d{1,2}:\d{2})\s*-\s*(\d{1,2}:\d{2})$/i);
    if (!m) return `Invalid timetable line "${line}". Use e.g. "Mon 18:00-19:00".`;
    out.push({ day: m[1][0].toUpperCase() + m[1].slice(1).toLowerCase(), start: m[2], end: m[3] });
  }
  return out;
}
