import type { Metadata } from "next";
import { listPublicTeachers } from "@/services/courses";
import { EmptyState } from "@/components/shared/empty-state";
export const revalidate = 300;   // public data is cached for 5 minutes (ISR)
export const metadata: Metadata = { title: "Our Teachers" };
export default async function Teachers() {
  const teachers = await listPublicTeachers();
  return (
    <main className="mx-auto max-w-4xl px-4 py-12"><h1 className="mb-8 text-4xl font-bold">Our teachers</h1>
      {teachers.length === 0 ? <EmptyState title="Teacher profiles coming soon" /> :
        <div className="grid gap-5 md:grid-cols-2">{teachers.map((t) => (
          <div key={t.id} className="rounded-xl border border-navy/10 p-5"><h2 className="text-xl">{t.full_name}</h2><p className="text-sm text-rojo">{t.qualifications}</p><p className="mt-2 text-navy/70">{t.bio}</p></div>))}</div>}
    </main>
  );
}
