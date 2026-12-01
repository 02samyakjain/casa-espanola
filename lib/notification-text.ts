export const inr = (n: unknown) => `₹${Number(n).toLocaleString("en-IN")}`;
export const when = (iso: unknown) => (iso ? new Date(String(iso)).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" }) : "");
/** Human text for an in-app notification row. WhatsApp/email templates (Stage 7) map from the same keys. */
export function describe(template: string, p: Record<string, any>): { title: string; body: string; href?: string } {
  switch (template) {
    case "homework_new": return { title: "New homework", body: `${p.title} · due ${when(p.due_at)}`, href: "/student/homework" };
    case "homework_graded": return { title: "Homework graded", body: `${p.title}: ${p.marks}/${p.max}`, href: "/student/homework" };
    case "homework_returned": return { title: "Homework returned", body: `${p.title} needs corrections`, href: "/student/homework" };
    case "class_scheduled": return { title: "Class scheduled", body: `${p.count ?? 1} class(es) starting ${when(p.starts_at)}` };
    case "class_changed": return { title: "Class rescheduled", body: `Now ${when(p.starts_at)}` };
    case "payment_success": return { title: "Payment received", body: `${inr(p.amount)} received. Thank you.`, href: "/student/fees" };
    case "fee_reminder": return { title: p.kind === "overdue" ? "Fee overdue" : p.kind === "due_today" ? "Fee due today" : "Fee due soon", body: `${inr(p.outstanding)} due ${p.due_date}`, href: "/student/fees" };
    case "exam_results": return { title: "Exam results released", body: String(p.title ?? ""), href: `/student/exams/${p.quiz_id}/result` };
    case "speaking_new": return { title: "New speaking task", body: `${p.title}${p.due_at ? ` · due ${when(p.due_at)}` : ""}`, href: "/student/speaking" };
    case "speaking_feedback": return { title: "Speaking feedback ready", body: String(p.title ?? ""), href: "/student/speaking" };
    case "speaking_resubmit": return { title: "Please record again", body: `${p.title}: your teacher asked for a resubmission`, href: "/student/speaking" };
    case "certificate_issued": return { title: "Your certificate is ready", body: `Spanish ${p.level}`, href: "/student/certificates" };
    case "homework_deadline": return { title: "Homework due soon", body: `${p.title} · due ${when(p.due_at)}`, href: "/student/homework" };
    case "class_reminder": return { title: "Class reminder", body: `${p.batch} · ${when(p.starts_at)}${p.where ? ` · ${p.where}` : ""}` };
    case "announcement": return { title: String(p.title ?? "Announcement"), body: String(p.body ?? "").slice(0, 160), href: "/announcements" };
    case "new_enquiry": return { title: "New enquiry", body: `${p.name}${p.course ? ` · ${p.course}` : ""} · via ${p.source ?? "website"}`, href: "/admin/leads" };
    case "lead_followup": return { title: "Lead follow-ups due", body: p.name ? `Follow up with ${p.name}` : `${p.count} lead(s) need a follow-up today`, href: p.lead_id ? `/admin/leads/${p.lead_id}` : "/admin/leads?due=today" };
    case "demo_confirmed": return { title: "Your demo class is confirmed", body: `Hi ${p.name}, your free demo is on ${when(p.starts_at)}${p.where ? ` (${p.where})` : ""}. See you there!` };
    default: return { title: "Notification", body: template.replace(/_/g, " ") };
  }
}
