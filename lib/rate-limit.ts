import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";

// In-memory sliding window: only a FALLBACK. On serverless every instance has its own memory, so it alone does not limit anything.
const hits = new Map<string, number[]>();
function memoryLimit(key: string, max: number, windowMs: number): boolean {
  const now = Date.now(); const recent = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
  if (recent.length >= max) { hits.set(key, recent); return false; }
  recent.push(now); hits.set(key, recent); if (hits.size > 5000) hits.clear(); return true;
}
/** Shared limiter backed by Postgres (rate_limit_hit): one counter for all instances. Returns true if the request may proceed. */
export async function rateLimit(key: string, max = 5, windowMs = 60_000): Promise<boolean> {
  try {
    const { data, error } = await createAdminClient().rpc("rate_limit_hit", { p_key: key.slice(0, 200), p_max: max, p_window_secs: Math.max(1, Math.round(windowMs / 1000)) });
    if (error || typeof data !== "boolean") return memoryLimit(key, max, windowMs);
    return data;
  } catch { return memoryLimit(key, max, windowMs); }   // database unreachable: degrade to per-instance limiting rather than locking everyone out
}
