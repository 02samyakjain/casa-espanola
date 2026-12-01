"use client";
import { useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { requestUpload } from "@/lib/actions-upload";
import { submitSpeaking } from "@/lib/actions-speaking";
import { Button } from "@/components/ui/button";

const MAX_SECONDS = 300;
export function VoiceRecorder({ taskId, onDone }: { taskId: string; onDone?: () => void }) {
  const [state, setState] = useState<"idle" | "recording" | "ready" | "uploading" | "done">("idle");
  const [blob, setBlob] = useState<{ b: Blob; ext: string } | null>(null); const [url, setUrl] = useState<string | null>(null); const [secs, setSecs] = useState(0); const [err, setErr] = useState("");
  const rec = useRef<MediaRecorder | null>(null); const chunks = useRef<Blob[]>([]); const timer = useRef<ReturnType<typeof setInterval>>(undefined); const stream = useRef<MediaStream | null>(null);
  useEffect(() => () => { clearInterval(timer.current); stream.current?.getTracks().forEach((t) => t.stop()); if (url) URL.revokeObjectURL(url); }, [url]);
  async function start() {
    setErr("");
    try {
      if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") throw new Error("Recording is not supported in this browser. Upload an audio file instead.");
      stream.current = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mime = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4"].find((m) => MediaRecorder.isTypeSupported(m)); rec.current = new MediaRecorder(stream.current, mime ? { mimeType: mime } : undefined); chunks.current = [];
      rec.current.ondataavailable = (e) => e.data.size && chunks.current.push(e.data);
      rec.current.onstop = () => { const type = rec.current?.mimeType || "audio/webm"; const b = new Blob(chunks.current, { type }); setBlob({ b, ext: type.includes("mp4") ? "m4a" : "webm" }); setUrl(URL.createObjectURL(b)); setState("ready"); stream.current?.getTracks().forEach((t) => t.stop()); };
      rec.current.start(); setSecs(0); setState("recording"); timer.current = setInterval(() => setSecs((x) => { if (x + 1 >= MAX_SECONDS) stop(); return x + 1; }), 1000);
    } catch (e: any) { setErr(e?.name === "NotAllowedError" ? "Microphone access was blocked. Allow it in your browser settings, or upload a file." : e.message ?? "Could not start recording."); }
  }
  function stop() { clearInterval(timer.current); if (rec.current?.state === "recording") rec.current.stop(); }
  function pickFile(e: React.ChangeEvent<HTMLInputElement>) { const f = e.target.files?.[0]; if (!f) return; if (f.size > 25 * 1024 * 1024) return setErr("File is larger than 25 MB."); setErr(""); setBlob({ b: f, ext: f.name.split(".").pop()?.toLowerCase() ?? "mp3" }); setUrl(URL.createObjectURL(f)); setState("ready"); }
  async function upload() {
    if (!blob) return; setState("uploading"); setErr("");
    const t = await requestUpload("speaking", `recording.${blob.ext}`);
    if ("error" in t && t.error) { setErr(t.error); return setState("ready"); }
    const up = await createClient().storage.from("speaking").uploadToSignedUrl(t.path!, t.token!, blob.b, { contentType: (blob.b.type || "audio/webm").split(";")[0] });
    if (up.error) { setErr("Upload failed. Check your connection and try again."); return setState("ready"); }
    const r = await submitSpeaking(taskId, t.path!); if (r?.ok) { setState("done"); onDone?.(); } else { setErr(r?.error ?? "Could not submit."); setState("ready"); }
  }
  if (state === "done") return <p role="status" className="text-sm text-green-700">Recording submitted. Your teacher will listen and reply.</p>;
  return (<div className="space-y-3">
    <div className="flex flex-wrap items-center gap-3">
      {state === "idle" && <Button onClick={start} variant="accent">● Record</Button>}
      {state === "recording" && <><Button onClick={stop} variant="outline">■ Stop</Button><span className="font-mono text-sm text-rojo" aria-live="off">● {Math.floor(secs / 60)}:{String(secs % 60).padStart(2, "0")} / 5:00</span></>}
      {(state === "idle" || state === "ready") && <label className="text-sm text-navy">or upload a file <input type="file" accept="audio/*,.mp3,.wav,.m4a,.webm,.ogg" onChange={pickFile} className="ml-1 text-xs" /></label>}</div>
    {url && <audio controls src={url} className="w-full" />}
    {state === "ready" && <div className="flex gap-2"><Button onClick={upload}>Submit this recording</Button><Button variant="ghost" onClick={() => { setBlob(null); setUrl(null); setState("idle"); }}>Discard</Button></div>}
    {state === "uploading" && <p className="text-sm text-navy/70">Uploading…</p>}
    {err && <p role="alert" className="text-sm text-rojo">{err}</p>}</div>);
}
