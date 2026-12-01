import Link from "next/link";
import { Button } from "@/components/ui/button";
const nav = [["Courses","/courses"],["Fees","/fees"],["Teachers","/teachers"],["About","/about"],["Contact","/contact"]];
export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-navy/10 bg-white/90 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4">
        <Link href="/" className="font-display text-xl font-bold text-navy">Casa <span className="text-rojo">Española</span></Link>
        <nav className="hidden gap-6 text-sm md:flex">{nav.map(([l, h]) => <Link key={h} href={h} className="text-navy/80 hover:text-navy">{l}</Link>)}</nav>
        <div className="flex gap-2">
          <Button asChild variant="ghost" size="sm"><Link href="/login">Log in</Link></Button>
          <Button asChild variant="accent" size="sm"><Link href="/demo">Free demo</Link></Button>
        </div>
      </div>
      <nav className="flex justify-center gap-4 border-t border-navy/5 py-2 text-xs md:hidden">{nav.map(([l, h]) => <Link key={h} href={h} className="text-navy/80">{l}</Link>)}</nav>
    </header>
  );
}
