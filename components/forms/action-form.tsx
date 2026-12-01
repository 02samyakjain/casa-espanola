"use client";
import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import type { ActionState } from "@/lib/action-state";

export function ActionForm({ action, children, submit = "Save", className, variant = "default" }: {
  action: (s: ActionState, fd: FormData) => Promise<ActionState>; children: React.ReactNode; submit?: string; className?: string; variant?: "default" | "accent" | "outline";
}) {
  const [state, formAction, pending] = useActionState(action, undefined);
  return (
    <form action={formAction} className={className ?? "space-y-4"}>
      {children}
      {state?.error && <p role="alert" className="text-sm text-rojo">{state.error}</p>}
      {state?.ok && <p role="status" className="text-sm text-green-700">{state.message ?? "Saved."}</p>}
      <Button type="submit" variant={variant} disabled={pending}>{pending ? "Saving…" : submit}</Button>
    </form>
  );
}
