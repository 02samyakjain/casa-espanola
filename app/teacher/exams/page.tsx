import { requireRole } from "@/lib/permissions";
import { ExamsView } from "@/components/exams/exams-view";
export default async function Page() { return <ExamsView s={await requireRole("teacher")} base="/teacher" />; }
