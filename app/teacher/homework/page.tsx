import { requireRole } from "@/lib/permissions";
import { HomeworkView } from "@/components/teaching/homework-view";
export default async function Page() { return <HomeworkView s={await requireRole("teacher")} base="/teacher" />; }
