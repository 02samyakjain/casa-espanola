import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { listCourses } from "@/services/courses";
import { inr } from "@/lib/utils";
import { EmptyState } from "@/components/shared/empty-state";
export const revalidate = 300;   // public data is cached for 5 minutes (ISR)

export default async function Home() {
  const courses = await listCourses().catch(() => []);
  return (
    <main>
      <section className="bg-ivory">
        <div className="mx-auto grid max-w-6xl gap-8 px-4 py-20 md:grid-cols-2 md:items-center">
          <div>
            <p className="mb-3 text-sm font-semibold uppercase tracking-widest text-rojo">Academia de español</p>
            <h1 className="text-4xl font-bold leading-tight md:text-5xl">Speak Spanish with confidence.</h1>
            <p className="mt-4 text-lg text-navy/80">Structured A1–B2 courses, small batches and dedicated teachers — in class or online.</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Button asChild size="lg" variant="accent"><Link href="/demo">Book a free demo</Link></Button>
              <Button asChild size="lg" variant="outline"><Link href="/courses">Explore courses</Link></Button>
            </div>
          </div>
          <div className="rounded-2xl bg-navy p-8 text-white">
            <div className="font-display text-2xl">¡Hola! ¿Cómo estás?</div>
            <ul className="mt-4 space-y-2 text-white/85"><li>• Live online &amp; offline batches</li><li>• Homework, speaking practice &amp; tests</li><li>• Certificates you can verify online</li></ul>
          </div>
        </div>
      </section>
      <section className="mx-auto max-w-6xl px-4 py-16">
        <h2 className="mb-8 text-3xl font-bold">Our courses</h2>
        {courses.length === 0 ? <EmptyState title="Courses will appear here" hint="Add courses in the admin dashboard." /> : (
          <div className="grid gap-5 md:grid-cols-4">
            {courses.map((c) => (
              <Card key={c.id}><CardHeader><div className="font-display text-3xl font-bold text-rojo">{c.level}</div><div className="font-medium text-navy">{c.name}</div></CardHeader>
                <CardContent><p className="text-sm text-navy/70">{c.duration_weeks} weeks · {inr(Number(c.fee_amount))}</p>
                  <Button asChild variant="outline" size="sm" className="mt-3"><Link href={`/courses/${c.slug}`}>Details</Link></Button></CardContent></Card>
            ))}
          </div>)}
      </section>
    </main>
  );
}
