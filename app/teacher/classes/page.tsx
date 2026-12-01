import { requireRole } from "@/lib/permissions";
import { ClassesView } from "@/components/teaching/classes-view";
export default async function Page() { return <ClassesView s={await requireRole("teacher")} base="/teacher" />; }
