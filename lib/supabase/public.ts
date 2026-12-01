import { createClient } from "@supabase/supabase-js";
/** Anonymous, cookie-free client for the public website. Because it never reads cookies, pages using it can be statically cached (ISR). */
export const createPublicClient = () =>
  createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: (input, init) => fetch(input, { ...init, next: { revalidate: 300 } }) },
  });
