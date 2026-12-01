import { requireRole } from "@/lib/permissions";
import { createAdminClient } from "@/lib/supabase/admin";
import { audit } from "@/lib/audit";
import { toCsv } from "@/lib/csv";
export async function GET() {
  const s = await requireRole("admin");
  const { data } = await createAdminClient().from("students").select("student_code,status,date_of_birth,guardian_name,whatsapp_number,created_at,profiles:profile_id(full_name,email,phone,is_active)").order("student_code");
  const head = ["Student ID", "Name", "Email", "Phone", "Status", "Account active", "Guardian", "WhatsApp", "Date of birth", "Joined"];
  const rows = (data ?? []).map((r: any) => [r.student_code, r.profiles?.full_name, r.profiles?.email, r.profiles?.phone, r.status, r.profiles?.is_active, r.guardian_name, r.whatsapp_number, r.date_of_birth, r.created_at?.slice(0, 10)]);
  await audit(s.user.id, "export", "students", undefined, { rows: rows.length });
  return new Response(toCsv([head, ...rows]), { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="students.csv"' } });
}
