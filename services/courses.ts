import { createPublicClient } from "@/lib/supabase/public";
import type { Course } from "@/types";
// Public catalogue: anonymous + cacheable. Failures return empty results so a Supabase hiccup never breaks the marketing site.
export async function listCourses(): Promise<Course[]> {
  try { const { data, error } = await createPublicClient().from("courses").select("*").eq("is_published", true).order("level"); if (error) return []; return (data ?? []) as Course[]; } catch { return []; }
}
export async function getCourse(slug: string): Promise<Course | null> {
  try { const { data } = await createPublicClient().from("courses").select("*").eq("slug", slug).eq("is_published", true).maybeSingle(); return (data as Course) ?? null; } catch { return null; }
}
export async function listPublicTeachers(): Promise<{ id: string; full_name: string; bio: string | null; qualifications: string | null }[]> {
  try { const { data } = await createPublicClient().rpc("public_teachers"); return (data ?? []) as any[]; } catch { return []; }
}
