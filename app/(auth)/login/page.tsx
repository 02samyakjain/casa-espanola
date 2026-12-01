import type { Metadata } from "next";
import { AuthForm } from "@/components/forms/auth-form";
import { signIn } from "../actions";
export const metadata: Metadata = { title: "Log in" };
export default async function Login({ searchParams }: { searchParams: Promise<{ next?: string; error?: string }> }) {
  const sp = await searchParams;
  return (
    <main className="mx-auto max-w-sm px-4 py-16"><h1 className="mb-6 text-center text-3xl font-bold">Log in</h1>
      {sp.error === "inactive" && <p className="mb-4 rounded bg-rojo/10 p-3 text-sm text-rojo">Your account is deactivated.</p>}
      {sp.error === "link" && <p className="mb-4 rounded bg-rojo/10 p-3 text-sm text-rojo">That link is invalid or has expired. Request a new one.</p>}
      {sp.error === "norole" && <p className="mb-4 rounded bg-rojo/10 p-3 text-sm text-rojo">No role is assigned to your account yet. Contact the academy.</p>}
      <AuthForm mode="login" action={signIn} next={sp.next} /></main>
  );
}
