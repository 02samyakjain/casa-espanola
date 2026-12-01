import type { Metadata } from "next";
import { AuthForm } from "@/components/forms/auth-form";
import { register } from "../actions";
export const metadata: Metadata = { title: "Student Registration" };
export default function Register() {
  return <main className="mx-auto max-w-sm px-4 py-16"><h1 className="mb-6 text-center text-3xl font-bold">Student registration</h1><AuthForm mode="register" action={register} /></main>;
}
