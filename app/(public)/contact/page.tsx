import type { Metadata } from "next";
import { LeadForm } from "@/components/forms/lead-form";
export const metadata: Metadata = { title: "Contact" };
export default function Contact() {
  return <main className="mx-auto max-w-xl px-4 py-12"><h1 className="mb-2 text-4xl font-bold">Contact us</h1><p className="mb-6 text-navy/70">Ask about courses, timings or fees.</p><LeadForm kind="enquiry" /></main>;
}
