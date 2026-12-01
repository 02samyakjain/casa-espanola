import type { Metadata } from "next";
import { listCourses } from "@/services/courses";
import { inr } from "@/lib/utils";
export const revalidate = 300;   // public data is cached for 5 minutes (ISR)
export const metadata: Metadata = { title: "Course Fees" };
export default async function Fees() {
  const courses = await listCourses();
  return (
    <main className="mx-auto max-w-3xl px-4 py-12"><h1 className="mb-6 text-4xl font-bold">Course fees</h1>
      <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr className="border-b text-navy/60"><th className="py-2">Level</th><th>Course</th><th>Duration</th><th className="text-right">Fee</th></tr></thead>
        <tbody>{courses.map((c) => <tr key={c.id} className="border-b"><td className="py-3 font-semibold text-rojo">{c.level}</td><td>{c.name}</td><td>{c.duration_weeks} weeks</td><td className="text-right font-medium">{inr(Number(c.fee_amount))}</td></tr>)}</tbody></table></div>
      <p className="mt-4 text-sm text-navy/60">Installment plans and online payment (UPI / cards) are available after registration.</p></main>
  );
}
