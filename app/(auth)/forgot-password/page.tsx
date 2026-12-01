import type { Metadata } from "next";
import { AuthForm } from "@/components/forms/auth-form";
import { requestPasswordReset } from "../actions";
export const metadata: Metadata = { title: "Reset password" };
export default function Forgot() { return <main className="mx-auto max-w-sm px-4 py-16"><h1 className="mb-6 text-center text-3xl font-bold">Reset password</h1><AuthForm mode="forgot" action={requestPasswordReset} /></main>; }
