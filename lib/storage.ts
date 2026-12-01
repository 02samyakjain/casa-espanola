import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";

export type FileKind = "pdf" | "docx" | "pptx" | "image" | "audio" | "video";
const EXT: Record<string, FileKind> = { pdf: "pdf", docx: "docx", pptx: "pptx", png: "image", jpg: "image", jpeg: "image", webp: "image", gif: "image", mp3: "audio", wav: "audio", m4a: "audio", ogg: "audio", webm: "audio", mp4: "video", mov: "video" };
export const BUCKET_KINDS: Record<string, FileKind[]> = {
  materials: ["pdf", "docx", "pptx", "image", "audio", "video"],
  reference: ["pdf", "docx", "image", "audio"],
  submissions: ["pdf", "docx", "image", "audio"],
  speaking: ["audio"],
};
export const PREVIEWABLE: FileKind[] = ["pdf", "image", "audio", "video"];

export const extOf = (n: string) => n.split(".").pop()?.toLowerCase() ?? "";
export const kindOf = (name: string): FileKind | null => EXT[extOf(name)] ?? null;
export const safeName = (n: string) => n.normalize("NFKD").replace(/[^\w.\-]+/g, "_").slice(-80);

/** Server decides the object path; client may only upload to exactly this path with this one-time token. */
export async function createUploadTicket(bucket: string, userId: string, filename: string) {
  const kind = kindOf(filename);
  if (!BUCKET_KINDS[bucket] || !kind || !BUCKET_KINDS[bucket].includes(kind)) return { error: "This file type is not allowed here." } as const;
  const path = `${userId}/${crypto.randomUUID()}-${safeName(filename)}`;
  const { data, error } = await createAdminClient().storage.from(bucket).createSignedUploadUrl(path);
  if (error || !data) return { error: "Could not start upload." } as const;
  return { path, token: data.token, kind } as const;
}
/** After upload: path must sit under the user's own folder and the object must really exist. */
export async function verifyUploaded(bucket: string, userId: string, path: string): Promise<FileKind | null> {
  if (!path.startsWith(`${userId}/`) || path.includes("..")) return null;
  const kind = kindOf(path);
  if (!kind || !BUCKET_KINDS[bucket]?.includes(kind)) return null;
  const [folder, ...rest] = [path.slice(0, path.lastIndexOf("/")), path.slice(path.lastIndexOf("/") + 1)];
  const { data } = await createAdminClient().storage.from(bucket).list(folder, { search: rest[0], limit: 1 });
  return data?.some((o) => o.name === rest[0]) ? kind : null;
}
export async function signedUrl(bucket: string, path: string, opts: { download?: boolean; filename?: string } = {}) {
  const { data } = await createAdminClient().storage.from(bucket).createSignedUrl(path, 60, opts.download ? { download: opts.filename ?? true } : undefined);
  return data?.signedUrl ?? null;   // 60-second link, minted per request after the permission check
}
export const removeObject = (bucket: string, path: string) => createAdminClient().storage.from(bucket).remove([path]);
