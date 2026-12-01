import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
export async function audit(actorId: string, action: string, entity: string, entityId?: string, detail?: Record<string, unknown>) {
  await createAdminClient().from("audit_logs").insert({ actor_id: actorId, action, entity, entity_id: entityId ?? null, detail: detail ?? null });
}
