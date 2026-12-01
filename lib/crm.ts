export const STAGES = ["new", "contacted", "demo_booked", "demo_completed", "interested", "converted", "lost"] as const;
export const SOURCES = ["website", "whatsapp", "instagram", "referral", "phone", "offline"] as const;
export type Stage = (typeof STAGES)[number];
export const stageLabel = (s: string) => s.replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase());
export const stageTone: Record<string, string> = { new: "bg-brand/10 text-brand", contacted: "bg-amber-100 text-amber-800", demo_booked: "bg-purple-100 text-purple-800", demo_completed: "bg-purple-100 text-purple-800", interested: "bg-emerald-100 text-emerald-800", converted: "bg-green-600 text-white", lost: "bg-slate-200 text-slate-600" };
