"use client";
import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { saveAnswers, submitAttempt } from "@/lib/actions-exams";

type Q = { id: string; type: string; prompt: string; options: any; marks: number; hasAudio: boolean };
const mmss = (ms: number) => { const s = Math.max(0, Math.ceil(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; };

export function ExamRunner({ attemptId, quizId, title, paper, initial, remainingMs }: { attemptId: string; quizId: string; title: string; paper: Q[]; initial: Record<string, any>; remainingMs: number }) {
  const router = useRouter(); const [answers, setAnswers] = useState<Record<string, any>>(initial); const [left, setLeft] = useState(remainingMs);
  const [msg, setMsg] = useState(""); const [pending, start] = useTransition(); const end = useRef(Date.now() + remainingMs); const dirty = useRef(false); const sent = useRef(false); const ans = useRef(answers);
  ans.current = answers;
  const set = (id: string, v: any) => { dirty.current = true; setAnswers((a) => ({ ...a, [id]: v })); };
  const finish = (auto: boolean) => { if (sent.current) return; sent.current = true; setMsg(auto ? "Time is up. Submitting…" : "Submitting…"); start(async () => { await submitAttempt(attemptId, ans.current); router.replace(`/student/exams/${quizId}`); router.refresh(); }); };
  useEffect(() => { const t = setInterval(() => { const r = end.current - Date.now(); setLeft(r); if (r <= 0) finish(true); }, 500); return () => clearInterval(t); }, []);    // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const t = setInterval(async () => { if (!dirty.current || sent.current) return; dirty.current = false; const r = await saveAnswers(attemptId, ans.current); setMsg(r.ok ? "Progress saved" : r.expired ? "Time is up" : "Could not save. Check your connection."); if (!r.ok) dirty.current = true; }, 15000); return () => clearInterval(t); }, [attemptId]);
  const low = left < 60_000;
  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div className="sticky top-0 z-10 flex items-center justify-between rounded-xl bg-navy px-4 py-3 text-white"><span className="font-display text-lg">{title}</span><span className={`font-mono text-lg ${low ? "text-rojo animate-pulse" : ""}`} aria-live="off">{mmss(left)}</span></div>
      {paper.map((q, n) => (<fieldset key={q.id} className="rounded-xl bg-white p-5"><legend className="sr-only">Question {n + 1}</legend>
        <div className="mb-3 flex justify-between gap-3"><p className="font-medium text-navy"><span className="mr-2 text-rojo">{n + 1}.</span>{q.prompt}</p><span className="whitespace-nowrap text-xs text-navy/50">{q.marks} mark{q.marks === 1 ? "" : "s"}</span></div>
        {q.hasAudio && <audio controls controlsList="nodownload" src={`/api/quiz-audio/${q.id}`} className="mb-3 w-full" />}
        <Answer q={q} v={answers[q.id]} onChange={(v) => set(q.id, v)} /></fieldset>))}
      <div className="flex items-center justify-between"><span role="status" className="text-sm text-navy/60">{msg}</span>
        <Button variant="accent" size="lg" disabled={pending} onClick={() => { if (confirm("Submit your exam now? You cannot change answers afterwards.")) finish(false); }}>Submit exam</Button></div></div>);
}
function Answer({ q, v, onChange }: { q: Q; v: any; onChange: (v: any) => void }) {
  const box = "w-full rounded-md border border-navy/20 px-3 py-2 text-sm";
  switch (q.type) {
    case "mcq": case "audio": return <div className="space-y-2">{(q.options as string[]).map((o, i) => <label key={i} className="flex items-center gap-2 text-sm"><input type="radio" name={q.id} checked={v?.index === i} onChange={() => onChange({ index: i })} />{o}</label>)}</div>;
    case "true_false": return <div className="flex gap-6">{[true, false].map((b) => <label key={String(b)} className="flex items-center gap-2 text-sm"><input type="radio" name={q.id} checked={v?.value === b} onChange={() => onChange({ value: b })} />{b ? "True" : "False"}</label>)}</div>;
    case "fill_blank": return <input className={box} value={v?.text ?? ""} onChange={(e) => onChange({ text: e.target.value })} placeholder="Type the missing word(s)" autoComplete="off" spellCheck={false} />;
    case "translation": case "short_answer": return <textarea className={box} rows={3} value={v?.text ?? ""} onChange={(e) => onChange({ text: e.target.value })} maxLength={2000} />;
    case "match": { const o = q.options as { left: string[]; right: string[] }; const pairs: (number | null)[] = v?.pairs ?? o.left.map(() => null);
      return <div className="space-y-2">{o.left.map((l, i) => <div key={i} className="flex items-center gap-3 text-sm"><span className="w-1/2">{l}</span><select className={box} value={pairs[i] ?? ""} onChange={(e) => { const p = [...pairs]; p[i] = e.target.value === "" ? null : Number(e.target.value); onChange({ pairs: p }); }}><option value="">Choose…</option>{o.right.map((r, j) => <option key={j} value={j}>{r}</option>)}</select></div>)}</div>; }
    case "sentence_order": { const tokens = (q.options as { tokens: string[] }).tokens; const chosen: string[] = v?.tokens ?? []; const pool = [...tokens]; chosen.forEach((t) => { const i = pool.indexOf(t); if (i >= 0) pool.splice(i, 1); });
      return <div className="space-y-3"><div className="min-h-[2.75rem] rounded-md border border-dashed border-navy/30 p-2 text-sm">{chosen.length ? chosen.map((t, i) => <button type="button" key={i} onClick={() => onChange({ tokens: chosen.filter((_, k) => k !== i) })} className="m-1 rounded bg-navy px-2 py-1 text-white" title="Click to remove">{t}</button>) : <span className="text-navy/40">Click the words below in order</span>}</div>
        <div>{pool.map((t, i) => <button type="button" key={i} onClick={() => onChange({ tokens: [...chosen, t] })} className="m-1 rounded border border-navy/30 px-2 py-1 text-sm hover:bg-ivory">{t}</button>)}</div></div>; }
  }
  return null;
}
