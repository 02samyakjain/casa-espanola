import { NextResponse } from "next/server";
import { getSession } from "@/lib/permissions";
import { createAdminClient } from "@/lib/supabase/admin";
import { canManageBatch, isAdmin } from "@/lib/server/guards";
import { signedUrl } from "@/lib/storage";
import { GRACE_MS } from "@/lib/exams-server";
/** Exam audio is served only during the student's own live attempt (or to the exam's staff). It is not guessable or reusable. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params; if (!/^[0-9a-f-]{36}$/.test(id)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const s = await getSession(); if (!s?.profile?.is_active) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const db = createAdminClient(); const { data: q } = await db.from("questions").select("audio_path,quiz_id,quizzes:quiz_id(batch_id)").eq("id", id).maybeSingle();
  if (!q?.audio_path) return NextResponse.json({ error: "Not found" }, { status: 404 });
  let ok = false;
  if (s.roles.includes("admin") || s.roles.includes("teacher")) ok = isAdmin({ ...s } as any) || (await canManageBatch(s as any, (q as any).quizzes.batch_id));
  if (!ok && s.roles.includes("student")) {
    const { data: me } = await db.from("students").select("id").eq("profile_id", s.user.id).maybeSingle();
    const { data: at } = me ? await db.from("quiz_attempts").select("question_order,submitted_at,deadline_at").eq("quiz_id", q.quiz_id).eq("student_id", me.id).maybeSingle() : { data: null as any };
    ok = !!at && !at.submitted_at && Date.now() <= new Date(at.deadline_at).getTime() + GRACE_MS && (at.question_order as string[]).includes(id);
  }
  if (!ok) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const url = await signedUrl("reference", q.audio_path); return url ? NextResponse.redirect(url) : NextResponse.json({ error: "Unavailable" }, { status: 404 });
}
