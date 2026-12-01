import { inr, when } from "../notification-text";
/** Meta rejects template params with newlines/tabs or runs of spaces, and empty params. */
export const waParam = (v: unknown, max = 200) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max) || "-";
export const WA_LANG = process.env.WHATSAPP_TEMPLATE_LANG ?? "en";
type T = { name: string; params: (p: Record<string, any>) => string[] };
/** notification template key -> approved WhatsApp template. Bodies to submit to Meta are in docs/WHATSAPP_TEMPLATES.md. */
export const WA_TEMPLATES: Record<string, T> = {
  homework_new:       { name: "ce_homework_new",       params: (p) => [waParam(p.title), when(p.due_at)] },
  homework_deadline:  { name: "ce_homework_deadline",  params: (p) => [waParam(p.title), when(p.due_at)] },
  class_reminder:     { name: "ce_class_reminder",     params: (p) => [waParam(p.batch), when(p.starts_at), waParam(p.where)] },
  fee_reminder:       { name: "ce_fee_reminder",       params: (p) => [inr(p.outstanding), waParam(p.due_date)] },
  payment_success:    { name: "ce_payment_success",    params: (p) => [inr(p.amount)] },
  announcement:       { name: "ce_announcement",       params: (p) => [waParam(p.title)] },
  exam_results:       { name: "ce_exam_results",       params: (p) => [waParam(p.title)] },
  certificate_issued: { name: "ce_certificate_issued", params: (p) => [waParam(`Spanish ${p.level}`)] },
  demo_confirmed:     { name: "ce_demo_confirmed",     params: (p) => [waParam(p.name), when(p.starts_at), waParam(p.where)] },
  new_enquiry:        { name: "ce_new_enquiry",        params: (p) => [waParam(p.name), waParam(p.course), waParam(p.source)] },
};
