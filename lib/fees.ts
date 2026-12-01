// Pure fee logic (no server imports) so it can be unit tested.
export const toPaise = (rupees: number) => Math.round(rupees * 100);
export const addDays = (iso: string, days: number) => { const d = new Date(`${iso}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + days); return d.toISOString().slice(0, 10); };

export type Installment = { description: string; amount: number; due_date: string };
/** Splits total into n installments in whole paise; the last one absorbs rounding so the sum is exact. */
export function buildInstallments(totalRupees: number, n: number, firstDue: string, intervalDays = 30): Installment[] {
  if (!(totalRupees > 0) || !Number.isInteger(n) || n < 1 || n > 24) throw new Error("Invalid installment plan");
  const total = toPaise(totalRupees), base = Math.floor(total / n);
  return Array.from({ length: n }, (_, i) => ({
    description: n === 1 ? "Course fee" : `Installment ${i + 1} of ${n}`,
    amount: (i === n - 1 ? total - base * (n - 1) : base) / 100,
    due_date: addDays(firstDue, i * intervalDays),
  }));
}
/** The first installment not yet fully covered by verified payments. */
export function nextInstallment(items: { amount: number | string; due_date: string | null }[], paid: number, fallbackDue: string) {
  let cum = 0;
  for (const it of [...items].sort((a, b) => (a.due_date ?? fallbackDue).localeCompare(b.due_date ?? fallbackDue))) {
    cum += Number(it.amount);
    if (cum > paid + 1e-9) return { due_date: it.due_date ?? fallbackDue, outstanding: Math.round((cum - paid) * 100) / 100 };
  }
  return null;
}
/** Reminder cadence: 3 days before, on the due date, then weekly while overdue. */
export function reminderDue(dueDate: string, today: string): "upcoming" | "due_today" | "overdue" | null {
  const diff = Math.round((Date.parse(`${dueDate}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 864e5);
  if (diff === 3) return "upcoming"; if (diff === 0) return "due_today"; if (diff < 0 && (-diff) % 7 === 0) return "overdue"; return null;
}
