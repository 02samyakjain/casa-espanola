"use client";
import { Button } from "@/components/ui/button";
/** Never shows stack traces or messages to users; the digest lets you find the error in server logs. */
export function ErrorPanel({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (<div role="alert" className="mx-auto max-w-lg rounded-xl bg-white p-8 text-center"><h2 className="font-display text-2xl text-navy">Something went wrong</h2>
    <p className="mt-2 text-sm text-navy/70">We could not load this page. Please try again. If it keeps happening, contact the academy and quote the reference below.</p>
    {error.digest && <p className="mt-2 font-mono text-xs text-navy/50">Reference: {error.digest}</p>}<Button className="mt-4" onClick={reset}>Try again</Button></div>);
}
