import type { Metadata } from "next";
import Link from "next/link";
import { listCourses } from "@/services/courses";
import { EmptyState } from "@/components/shared/empty-state";
import { inr } from "@/lib/utils";
export const revalidate = 300;   // public data is cached for 5 minutes (ISR)
export const metadata: Metadata = { title: "Spanish Courses A1–B2", description: "Beginner to upper-intermediate Spanish courses." };
export default async function CoursesPage() {
  const courses = await listCourses();
  return (
    <main className="mx-auto max-w-4xl px-4 py-12">
      <h1 className="mb-8 text-4xl font-bold">Courses</h1>
      {courses.length === 0 ? <EmptyState title="No courses published yet" /> : (
        <div className="space-y-4">{courses.map((c) => (
          <Link key={c.id} href={`/courses/${c.slug}`} className="block rounded-xl border border-navy/10 p-5 hover:bg-ivory">
            <div className="flex items-baseline justify-between"><h2 className="text-2xl">{c.level} — {c.name}</h2><span className="font-medium text-navy">{inr(Number(c.fee_amount))}</span></div>
            <p className="mt-1 text-navy/70">{c.description}</p></Link>))}</div>)}
    </main>
  );
}
