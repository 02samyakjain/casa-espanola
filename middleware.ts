import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
type CookieToSet = { name: string; value: string; options?: Record<string, unknown> };

const PROTECTED = /^\/(admin|teacher|student|parent)(\/|$)/;
// Statically cached marketing pages cannot carry a per-request nonce, so they get a looser script policy.
// Everything with a session or user data (dashboards, auth, settings, verify...) gets the strict nonce policy.
const STATIC_PUBLIC = /^\/(courses(\/[^/]+)?|fees|teachers|about|contact|demo)?\/?$/;

function csp(nonce: string | null, dev: boolean) {
  const supa = process.env.NEXT_PUBLIC_SUPABASE_URL ?? ""; const supaWs = supa.replace(/^http/, "ws");
  return [
    "default-src 'self'",
    nonce ? `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ""}` : `script-src 'self' 'unsafe-inline'${dev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    `img-src 'self' data: blob: ${supa}`, `media-src 'self' blob: ${supa}`, "font-src 'self' data:",
    `connect-src 'self' ${supa} ${supaWs} https://api.razorpay.com https://lumberjack.razorpay.com${dev ? " ws:" : ""}`,
    "frame-src https://api.razorpay.com https://checkout.razorpay.com",
    "object-src 'none'", "base-uri 'self'", "form-action 'self'", "frame-ancestors 'none'",
    ...(dev ? [] : ["upgrade-insecure-requests"]), "report-uri /api/csp-report",
  ].join("; ");
}

export async function middleware(req: NextRequest) {
  const dev = process.env.NODE_ENV !== "production"; const path = req.nextUrl.pathname;
  const nonce = STATIC_PUBLIC.test(path) ? null : btoa(crypto.randomUUID());
  const policy = csp(nonce, dev);
  const header = process.env.CSP_ENFORCE === "true" ? "Content-Security-Policy" : "Content-Security-Policy-Report-Only";   // report-only until verified in a browser
  const reqHeaders = new Headers(req.headers); reqHeaders.set(header, policy); if (nonce) reqHeaders.set("x-nonce", nonce);
  let res = NextResponse.next({ request: { headers: reqHeaders } });

  if (PROTECTED.test(path)) {
    // Middleware only refreshes the session and blocks anonymous access. Real authorisation = requireRole() in each layout + Postgres RLS.
    const supabase = createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
      cookies: {
        getAll: () => req.cookies.getAll(),
        setAll: (list: CookieToSet[]) => {
          list.forEach(({ name, value }) => req.cookies.set(name, value)); reqHeaders.set("cookie", req.headers.get("cookie") ?? "");
          res = NextResponse.next({ request: { headers: reqHeaders } }); list.forEach(({ name, value, options }) => res.cookies.set(name, value, options));
        },
      },
    });
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { const url = req.nextUrl.clone(); url.pathname = "/login"; url.searchParams.set("next", path); return NextResponse.redirect(url); }
  }
  res.headers.set(header, policy);
  return res;
}
export const config = { matcher: ["/((?!api/|_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)"] };
