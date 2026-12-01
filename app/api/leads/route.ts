import { NextResponse } from "next/server";
import { requestIsSameOrigin } from "@/lib/csrf";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { rateLimit } from "@/lib/rate-limit";
import { fromLocalInput } from "@/lib/time";
import { phoneKey } from "@/lib/phone";
import { notify, adminUserIds } from "@/lib/notify";

const schema = z.object({
  kind: z.enum(["enquiry", "demo"]),
  name: z.string().trim().min(2).max(100),
  phone: z.string().trim().regex(/^[+\d][\d\s\-()]{7,19}$/, "Enter a valid phone number"),
  email: z.string().trim().email().max(200).optional().or(z.literal("")),
  course: z.enum(["A1", "A2", "B1", "B2"]).optional().or(z.literal("")),
  mode: z.enum(["online", "offline", "hybrid"]).optional(),
  preferred_at: z.string().optional(),
  whatsapp_consent: z.string().optional(),
  website: z.string().max(0).optional(), // honeypot
});

export async function POST(req: Request) {
  if (!requestIsSameOrigin(req)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
  if (!await rateLimit(`lead:${ip}`, 5, 10 * 60_000)) return NextResponse.json({ error: "Too many requests. Please try later." }, { status: 429 });
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid input" }, { status: 400 });
  const d = parsed.data;
  if (d.website) return NextResponse.json({ message: "Thank you!" });   // bot: pretend success

  const db = createAdminClient();
  const key = phoneKey(d.phone); const consent = d.whatsapp_consent === "on" ? new Date().toISOString() : null;
  // Duplicate handling: reuse the open lead for this phone instead of creating another.
  const { data: existing } = await db.from("leads").select("id").eq("phone_normalized", key).not("stage", "in", "(converted,lost)").maybeSingle();
  let leadId = existing?.id as string | undefined;
  if (!leadId) {
    const { data, error } = await db.from("leads").insert({
      name: d.name, phone: d.phone, email: d.email || null, interested_course: d.course || null,
      preferred_mode: d.mode ?? null, source: "website", stage: d.kind === "demo" ? "demo_booked" : "new", whatsapp_consent_at: consent,
    }).select("id").single();
    if (error) return NextResponse.json({ error: "Could not save your request." }, { status: 500 });
    leadId = data.id;
  }
  if (existing && consent) await db.from("leads").update({ whatsapp_consent_at: consent }).eq("id", leadId);
  await db.from("lead_activities").insert({ lead_id: leadId, kind: d.kind === "demo" ? "demo_requested" : "enquiry", detail: existing ? "Repeat submission from website" : "Website form" });
  if (d.kind === "demo") {
    if (!fromLocalInput(d.preferred_at)) return NextResponse.json({ error: "Choose a valid date and time." }, { status: 400 });
    await db.from("demo_bookings").insert({ lead_id: leadId, name: d.name, phone: d.phone, email: d.email || null, course: d.course || null, mode: d.mode ?? null, preferred_at: fromLocalInput(d.preferred_at) });
  }
  await notify(await adminUserIds(), "new_enquiry", { name: d.name, course: d.kind === "demo" ? `Demo request${d.course ? ` · ${d.course}` : ""}` : d.course || "", source: "website", lead_id: leadId }, { dedupe: `enq:${leadId}:${d.kind}:${new Date().toISOString().slice(0, 10)}` });
  return NextResponse.json({ message: d.kind === "demo" ? "Your demo request is received. We will confirm the slot shortly." : "Thank you! Our team will contact you soon." });
}
