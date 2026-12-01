"use server";
import { getSession } from "@/lib/permissions";
import { createUploadTicket } from "@/lib/storage";
import { teacherRow } from "@/lib/server/guards";

/** Authorises the upload BEFORE minting a ticket. Buckets: materials(admin/teacher), reference(admin/teacher), submissions(student). */
export async function requestUpload(bucket: string, filename: string) {
  const s = await getSession();
  if (!s || !s.profile?.is_active) return { error: "Please log in again." } as const;
  const staff = s.roles.includes("admin") || s.roles.includes("teacher");
  if (bucket === "submissions" || bucket === "speaking" ? !s.roles.includes("student") : !staff) return { error: "Not allowed." } as const;
  if (bucket === "materials" && !s.roles.includes("admin")) { const t = await teacherRow(s.user.id); if (!t?.can_upload_materials) return { error: "You do not have upload permission." } as const; }
  return createUploadTicket(bucket, s.user.id, filename);
}
