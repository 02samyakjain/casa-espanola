import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { AuthForm } from "@/components/forms/auth-form";
import { updatePassword } from "../actions";
export const metadata: Metadata = { title: "Set a new password" };
export const dynamic = "force-dynamic";
export default async function Reset() {
  const { data: { user } } = await (await createClient()).auth.getUser(); if (!user) redirect("/forgot-password");
  return <main className="mx-auto max-w-sm px-4 py-16"><h1 className="mb-6 text-center text-3xl font-bold">Set a new password</h1><AuthForm mode="reset" action={updatePassword} /></main>;
}
