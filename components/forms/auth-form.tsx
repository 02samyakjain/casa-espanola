"use client";
import { useActionState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import type { FormState } from "@/app/(auth)/actions";

export function AuthForm({ mode, action, next }: { mode: "login" | "register" | "forgot" | "reset"; action: (s: FormState, fd: FormData) => Promise<FormState>; next?: string }) {
  const [state, formAction, pending] = useActionState(action, undefined);
  return (
    <form action={formAction} className="space-y-4">
      {mode === "register" && <div><Label htmlFor="full_name">Full name</Label><Input id="full_name" name="full_name" required /></div>}
      {mode !== "reset" && <div><Label htmlFor="email">Email</Label><Input id="email" name="email" type="email" required autoComplete="email" /></div>}
      {mode === "register" && <div><Label htmlFor="phone">Phone</Label><Input id="phone" name="phone" type="tel" /></div>}
      {mode !== "forgot" && <div><Label htmlFor="password">{mode === "reset" ? "New password" : "Password"}</Label><Input id="password" name="password" type="password" required minLength={8} autoComplete={mode === "login" ? "current-password" : "new-password"} /></div>}
      {mode === "reset" && <div><Label htmlFor="confirm">Confirm password</Label><Input id="confirm" name="confirm" type="password" required minLength={8} autoComplete="new-password" /></div>}
      {next && <input type="hidden" name="next" value={next} />}
      {state?.error && <p role="alert" className="text-sm text-rojo">{state.error}</p>}
      {state?.notice && <p role="status" className="rounded-md bg-ivory p-3 text-sm text-navy">{state.notice}</p>}
      <Button type="submit" className="w-full" disabled={pending}>{pending ? "Please wait…" : mode === "login" ? "Log in" : mode === "register" ? "Create account" : mode === "forgot" ? "Send reset link" : "Update password"}</Button>
      {mode === "login" && <p className="text-center text-sm"><Link className="text-brand underline" href="/forgot-password">Forgot password?</Link></p>}
      {(mode === "login" || mode === "register") && <p className="text-center text-sm text-navy/70">{mode === "login" ? <>New student? <Link className="text-brand underline" href="/register">Register</Link></> : <>Already registered? <Link className="text-brand underline" href="/login">Log in</Link></>}</p>}
    </form>
  );
}
