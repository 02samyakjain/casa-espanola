// Pure exam logic (no server imports): grading, shuffling, question building. Unit tested.
export type QType = "mcq" | "true_false" | "fill_blank" | "match" | "sentence_order" | "translation" | "short_answer" | "audio";
export const QTYPES: { value: QType; label: string }[] = [
  { value: "mcq", label: "Multiple choice" }, { value: "true_false", label: "True / False" }, { value: "fill_blank", label: "Fill in the blank" },
  { value: "match", label: "Match the following" }, { value: "sentence_order", label: "Sentence arrangement" }, { value: "translation", label: "Translation" },
  { value: "short_answer", label: "Short answer (manual marking)" }, { value: "audio", label: "Audio comprehension" },
];
const round2 = (n: number) => Math.round(n * 100) / 100;
/** Accents are significant (Spanish!). Case, spacing and edge punctuation are not. */
export const norm = (s: unknown) => String(s ?? "").normalize("NFC").trim().toLowerCase().replace(/\s+/g, " ").replace(/^[\s¿¡"'“”‘’.,;:!?()]+|[\s¿¡"'“”‘’.,;:!?()]+$/g, "");

function xmur3(str: string) { let h = 1779033703 ^ str.length; for (let i = 0; i < str.length; i++) { h = Math.imul(h ^ str.charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19); } return () => { h = Math.imul(h ^ (h >>> 16), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); return (h ^= h >>> 16) >>> 0; }; }
function mulberry32(a: number) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
/** Deterministic Fisher-Yates: same seed => same order (so a reload never reshuffles an attempt). */
export function seededShuffle<T>(arr: readonly T[], seed: string): T[] { const r = mulberry32(xmur3(seed)()); const a = [...arr]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

export function attemptDeadline(startedAt: Date, durationMin: number, closesAt: Date | null): Date {
  const byDuration = new Date(startedAt.getTime() + durationMin * 60_000);
  return closesAt && closesAt < byDuration ? closesAt : byDuration;
}
export function quizWindow(opens: Date | null, closes: Date | null, now = new Date()): "not_open" | "open" | "closed" {
  if (opens && now < opens) return "not_open"; if (closes && now > closes) return "closed"; return "open";
}

export type GradeResult = { marks: number; correct: boolean | null; manual: boolean };
const zero: GradeResult = { marks: 0, correct: false, manual: false };
const blank = (v: unknown) => v == null || (typeof v === "string" && !v.trim());
export function gradeAnswer(q: { type: QType; marks: number }, key: any, answer: any): GradeResult {
  const full: GradeResult = { marks: Number(q.marks), correct: true, manual: false };
  if (answer == null || key == null) return q.type === "short_answer" ? zero : zero;
  switch (q.type) {
    case "mcq": case "audio": return Number.isInteger(answer.index) && answer.index === key.index ? full : zero;
    case "true_false": return typeof answer.value === "boolean" && answer.value === key.value ? full : zero;
    case "fill_blank": return !blank(answer.text) && (key.answers ?? []).some((a: string) => norm(a) === norm(answer.text)) ? full : zero;
    case "match": {
      const pairs: number[] = key.pairs ?? []; if (!pairs.length) return zero;
      const ok = pairs.filter((p, i) => answer.pairs?.[i] === p).length;
      return { marks: round2((Number(q.marks) * ok) / pairs.length), correct: ok === pairs.length, manual: false };
    }
    case "sentence_order": return Array.isArray(answer.tokens) && norm(answer.tokens.join(" ")) === norm(key.sentence) ? full : zero;
    case "translation":
      if (blank(answer.text)) return zero;
      return (key.answers ?? []).some((a: string) => norm(a) === norm(answer.text)) ? full : { marks: 0, correct: null, manual: true };   // not a listed translation => a teacher decides
    case "short_answer": return blank(answer.text) ? zero : { marks: 0, correct: null, manual: true };
  }
}

export type Built = { options: any; key: any } | { error: string };
const lines = (s: unknown) => String(s ?? "").split("\n").map((l) => l.trim()).filter(Boolean);
/** Turns teacher form input into stored options + answer key. Options never reveal the key (match/arrangement are shuffled at creation). */
export function buildQuestion(type: QType, f: Record<string, string | undefined>, seed = Math.random().toString(36)): Built {
  switch (type) {
    case "mcq": case "audio": {
      const opts = lines(f.options); const idx = parseInt(f.correct ?? "", 10) - 1;
      if (opts.length < 2 || opts.length > 8) return { error: "Give between 2 and 8 options, one per line." };
      if (new Set(opts.map(norm)).size !== opts.length) return { error: "Options must be different from each other." };
      if (!Number.isInteger(idx) || idx < 0 || idx >= opts.length) return { error: `Correct option must be a number from 1 to ${opts.length}.` };
      return { options: opts, key: { index: idx } };
    }
    case "true_false": if (f.correct !== "true" && f.correct !== "false") return { error: "Choose the correct answer." }; return { options: ["True", "False"], key: { value: f.correct === "true" } };
    case "fill_blank": { const a = lines(f.answers); if (!/_{3,}/.test(f.prompt ?? "")) return { error: "Put ____ (4 underscores) where the blank goes." }; if (!a.length) return { error: "Add at least one accepted answer." }; return { options: null, key: { answers: a } }; }
    case "match": {
      const pairs = lines(f.pairs).map((l) => l.split("|").map((x) => x.trim())); if (pairs.length < 2 || pairs.length > 10 || pairs.some((p) => p.length !== 2 || !p[0] || !p[1])) return { error: 'Enter 2–10 pairs, one per line, like "casa | house".' };
      const left = pairs.map((p) => p[0]), right0 = pairs.map((p) => p[1]); if (new Set(right0.map(norm)).size !== right0.length) return { error: "Right-hand items must be different." };
      let order = right0.map((_, i) => i); for (let t = 0; t < 12; t++) { order = seededShuffle(right0.map((_, i) => i), `${seed}:${t}`); if (order.some((v, i) => v !== i)) break; }
      if (order.every((v, i) => v === i)) order = [...order.slice(1), order[0]];
      const right = order.map((i) => right0[i]);
      return { options: { left, right }, key: { pairs: left.map((_, li) => order.indexOf(li)) } };   // pairs[li] = position of the correct item inside the shuffled right column
    }
    case "sentence_order": {
      const tokens = String(f.sentence ?? "").trim().split(/\s+/).filter(Boolean); if (tokens.length < 2 || tokens.length > 14) return { error: "Sentence must have 2–14 words." };
      let sh = tokens; for (let t = 0; t < 12; t++) { sh = seededShuffle(tokens, `${seed}:${t}`); if (sh.join(" ") !== tokens.join(" ")) break; }
      if (sh.join(" ") === tokens.join(" ") && new Set(tokens).size > 1) sh = [...tokens.slice(1), tokens[0]];
      return { options: { tokens: sh }, key: { sentence: tokens.join(" ") } };
    }
    case "translation": { const a = lines(f.answers); if (!a.length) return { error: "Add at least one accepted translation (others go to manual review)." }; return { options: null, key: { answers: a } }; }
    case "short_answer": return { options: null, key: { sample: f.sample?.trim() || null } };
  }
}

/** Shapes a client-supplied answer into exactly what grading expects. Anything malformed becomes null (= unanswered). */
export function sanitizeAnswer(type: QType, options: any, raw: any): any {
  if (raw == null || typeof raw !== "object") return null;
  switch (type) {
    case "mcq": case "audio": return Number.isInteger(raw.index) && raw.index >= 0 && raw.index < (options?.length ?? 0) ? { index: raw.index } : null;
    case "true_false": return typeof raw.value === "boolean" ? { value: raw.value } : null;
    case "fill_blank": case "translation": case "short_answer": return typeof raw.text === "string" ? { text: raw.text.slice(0, 2000) } : null;
    case "match": { const n = options?.left?.length ?? 0, m = options?.right?.length ?? 0; if (!Array.isArray(raw.pairs) || raw.pairs.length !== n) return null;
      return { pairs: raw.pairs.map((p: unknown) => (Number.isInteger(p) && (p as number) >= 0 && (p as number) < m ? p : null)) }; }
    case "sentence_order": { const pool = [...(options?.tokens ?? [])]; if (!Array.isArray(raw.tokens) || raw.tokens.length > pool.length) return null;
      for (const t of raw.tokens) { const i = pool.indexOf(t); if (i < 0) return null; pool.splice(i, 1); }   // may only use the provided words, each at most as often as given
      return { tokens: raw.tokens }; }
  }
}
