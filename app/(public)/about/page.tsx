import type { Metadata } from "next";
export const metadata: Metadata = { title: "About Us" };
export default function About() {
  return <main className="mx-auto max-w-3xl px-4 py-12"><h1 className="text-4xl font-bold">About Casa Española</h1>
    <p className="mt-4 text-lg text-navy/80">Casa Española is a Spanish language academy offering structured A1–B2 courses online and offline. Edit this page with your academy's story, teaching method and achievements.</p></main>;
}
