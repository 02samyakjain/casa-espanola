import Link from "next/link";
import { Button } from "@/components/ui/button";
export default function NotFound() {
  return (<main className="mx-auto max-w-lg px-4 py-24 text-center"><p className="font-display text-6xl font-bold text-rojo">404</p><h1 className="mt-2 text-3xl font-bold">Page not found</h1><p className="mt-2 text-navy/70">The page you are looking for does not exist or you do not have access to it.</p>
    <div className="mt-6 flex justify-center gap-3"><Button asChild><Link href="/">Home</Link></Button><Button asChild variant="outline"><Link href="/login">Log in</Link></Button></div></main>);
}
