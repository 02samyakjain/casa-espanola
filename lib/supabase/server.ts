import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
type CookieToSet = { name: string; value: string; options?: Record<string, unknown> };
/** Request-scoped client: runs AS the logged-in user, so RLS applies. */
export async function createClient() {
  const store = await cookies();
  return createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    cookies: {
      getAll: () => store.getAll(),
      setAll: (list: CookieToSet[]) => { try { list.forEach(({ name, value, options }) => store.set(name, value, options)); } catch { /* called from a Server Component */ } },
    },
  });
}
