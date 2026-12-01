import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "next/link";
import { getCourse, listCourses } from "@/services/courses";
import { Button } from "@/components/ui/button";
import { inr } from "@/lib/utils";
export const revalidate = 300;   // public data is cached for 5 minutes (ISR)
type P = { params: Promise<{ slug: string }> };
export async function generateStaticParams() { return (await listCourses()).map((c) => ({ slug: c.slug })); }   // pre-render every published course (ISR keeps it fresh)
export async function generateMetadata({ params }: P): Promise<Metadata> {
  const c = await getCourse((await params).slug);
  return c ? { title: `${c.level} ${c.name}`, description: c.description ?? undefined } : {};
}
export default async function CourseDetail({ params }: P) {
  const c = await getCourse((await params).slug);
  if (!c) notFound();
  return (
    <main className="mx-auto max-w-3xl px-4 py-12">
      <p className="font-display text-5xl font-bold text-rojo">{c.level}</p>
      <h1 className="mt-2 text-4xl font-bold">{c.name}</h1>
      <p className="mt-4 text-lg text-navy/80">{c.description}</p>
      <dl className="mt-6 grid grid-cols-2 gap-4 rounded-xl bg-ivory p-5"><div><dt className="text-sm text-navy/60">Duration</dt><dd className="font-medium">{c.duration_weeks} weeks</dd></div><div><dt className="text-sm text-navy/60">Fee</dt><dd className="font-medium">{inr(Number(c.fee_amount))}</dd></div></dl>
      {c.syllabus && <><h2 className="mt-8 text-2xl">Syllabus</h2><p className="mt-2 whitespace-pre-line text-navy/80">{c.syllabus}</p></>}
      <div className="mt-8 flex gap-3"><Button asChild variant="accent"><Link href="/demo">Book a free demo</Link></Button><Button asChild variant="outline"><Link href="/register">Register</Link></Button></div>
    </main>
  );
}
