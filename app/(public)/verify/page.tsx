import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Button } from "@/components/ui/button";
export const metadata: Metadata = { title: "Verify a certificate", robots: { index: false } };
export default function Verify() {
  async function go(fd: FormData) { "use server"; const n = String(fd.get("no") ?? "").trim().toUpperCase().slice(0, 40); redirect(`/verify/${encodeURIComponent(n)}`); }
  return (<main className="mx-auto max-w-md px-4 py-16"><h1 className="mb-2 text-4xl font-bold">Verify a certificate</h1><p className="mb-6 text-navy/70">Enter the certificate number printed at the bottom of the certificate, or scan its QR code.</p>
    <form action={go} className="flex gap-2"><input name="no" required placeholder="CE-CERT-2027-00001-A1B2C3" className="h-10 flex-1 rounded-md border border-navy/20 px-3 text-sm" /><Button>Verify</Button></form></main>);
}
