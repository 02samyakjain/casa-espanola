/**
 * DEVELOPMENT / DEMO ONLY. Creates clearly-labelled sample people and a sample batch so every dashboard has something to show.
 *   npm run seed:demo         (needs .env.local with the Supabase URL + service role key, and ALLOW_DEMO_SEED=true)
 *   npm run seed:demo:clean   removes everything this script created
 * Sample accounts use @example.invalid addresses, are flagged profiles.is_sample = true, and get a random password printed ONCE.
 * It refuses to run in production, and it never creates an admin (create yours with the SQL line in the README).
 */
import { createClient } from "@supabase/supabase-js";
import { randomBytes } from "node:crypto";
import { buildInstallments } from "../lib/fees";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) { console.error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY"); process.exit(1); }
if (process.env.NODE_ENV === "production" || process.env.ALLOW_DEMO_SEED !== "true") { console.error("Refusing to run: set ALLOW_DEMO_SEED=true and do not use NODE_ENV=production. Never seed a live academy."); process.exit(1); }
const db = createClient(url, key, { auth: { persistSession: false } });
const must = <T>(r: { data: T; error: { message: string } | null }, what: string): NonNullable<T> => { if (r.error || r.data == null) throw new Error(`${what}: ${r.error?.message}`); return r.data as NonNullable<T>; };

async function clean() {
  const { data: profs } = await db.from("profiles").select("id").eq("is_sample", true); const ids = (profs ?? []).map((p) => p.id);
  const { data: sts } = ids.length ? await db.from("students").select("id").in("profile_id", ids) : { data: [] as { id: string }[] };
  const sids = (sts ?? []).map((s) => s.id);
  if (sids.length) { const { data: inv } = await db.from("student_invoices").select("id").in("student_id", sids); const iids = (inv ?? []).map((i) => i.id); if (iids.length) { await db.from("invoice_items").delete().in("invoice_id", iids); await db.from("student_invoices").delete().in("id", iids); } }
  await db.from("batches").delete().eq("is_sample", true);
  for (const id of ids) await db.auth.admin.deleteUser(id);          // cascades to profiles/students/teachers/parents/attendance/...
  console.log(`Removed ${ids.length} sample accounts and the sample batch.`);
}
async function seed() {
  const password = randomBytes(9).toString("base64url"); const mk = async (email: string, name: string, role: "teacher" | "student" | "parent") => {
    const { data, error } = await db.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { full_name: name } }); if (error || !data.user) throw new Error(`${email}: ${error?.message}`);
    await db.from("profiles").update({ is_sample: true, phone: null }).eq("id", data.user.id); await db.from("user_roles").insert({ user_id: data.user.id, role });
    return data.user.id; };
  const { data: course } = await db.from("courses").select("id").eq("level", "A1").order("created_at").limit(1).maybeSingle(); if (!course) throw new Error("Create or seed a course first (supabase/seed.sql).");
  const t = [] as string[]; for (const [i, n] of ["Sample Teacher Lucia", "Sample Teacher Mateo"].entries()) { const uid = await mk(`sample-teacher${i + 1}@example.invalid`, n, "teacher"); t.push(must(await db.from("teachers").insert({ profile_id: uid, bio: "Sample teacher profile (demo data).", qualifications: "Sample DELE C2" }).select("id").single(), "teacher").id); }
  const students = [] as { id: string; uid: string }[]; for (let i = 1; i <= 6; i++) { const uid = await mk(`sample-student${i}@example.invalid`, `Sample Student ${i}`, "student"); students.push({ uid, id: must(await db.from("students").insert({ profile_id: uid }).select("id").single(), "student").id }); }
  const pUid = await mk("sample-parent1@example.invalid", "Sample Parent", "parent"); const par = must(await db.from("parents").insert({ profile_id: pUid }).select("id").single(), "parent"); await db.from("parent_students").insert({ parent_id: par.id, student_id: students[0].id, relationship: "Parent" });
  const start = new Date(Date.now() - 14 * 864e5).toISOString().slice(0, 10);
  const batch = must(await db.from("batches").insert({ name: "SAMPLE A1 Evening", course_id: course.id, teacher_id: t[0], mode: "online", capacity: 12, start_date: start, status: "active", is_sample: true, timetable: [{ day: "Mon", start: "18:00", end: "19:00" }] }).select("id").single(), "batch");
  await db.from("batch_students").insert(students.map((s) => ({ batch_id: batch.id, student_id: s.id })));
  const sessions = [-14, -7, 0, 7, 14].map((d) => { const s = new Date(Date.now() + d * 864e5); s.setUTCHours(12, 30, 0, 0); return { batch_id: batch.id, teacher_id: t[0], starts_at: s.toISOString(), ends_at: new Date(s.getTime() + 36e5).toISOString(), mode: "online", meeting_url: "https://meet.example.invalid/sample" }; });
  const ss = must(await db.from("class_sessions").insert(sessions).select("id,starts_at"), "sessions");
  const past = ss.filter((x) => new Date(x.starts_at) < new Date()); await db.from("attendance").insert(past.flatMap((s) => students.map((st, i) => ({ session_id: s.id, student_id: st.id, status: i === 5 ? "absent" : i === 4 ? "late" : "present" }))));
  await db.from("assignments").insert({ batch_id: batch.id, title: "SAMPLE: Introduce yourself", instructions: "Write five sentences in Spanish about yourself.", due_at: new Date(Date.now() + 3 * 864e5).toISOString(), max_marks: 10 });
  const inv = must(await db.from("student_invoices").insert({ student_id: students[0].id, batch_id: batch.id, total_amount: 12000, due_date: buildInstallments(12000, 3, start)[2].due_date }).select("id").single(), "invoice");
  await db.from("invoice_items").insert(buildInstallments(12000, 3, start).map((i) => ({ ...i, invoice_id: inv.id }))); await db.rpc("recompute_invoice", { p_invoice: inv.id });
  console.log("\nSample data created (all flagged is_sample).\nLogin password for every sample account (shown once):", password, "\nStudent: sample-student1@example.invalid   Teacher: sample-teacher1@example.invalid   Parent: sample-parent1@example.invalid\nRemove it all with: npm run seed:demo:clean");
}
(process.argv[2] === "clean" ? clean() : seed()).catch((e) => { console.error(e.message); process.exit(1); });
