import type { Metadata } from "next";
import { LeadForm } from "@/components/forms/lead-form";
export const metadata: Metadata = { title: "Book a Free Demo" };
export default function Demo() {
  return <main className="mx-auto max-w-xl px-4 py-12"><h1 className="mb-2 text-4xl font-bold">Book a free demo class</h1><p className="mb-6 text-navy/70">Try a live class before you enrol.</p><LeadForm kind="demo" /></main>;
}
