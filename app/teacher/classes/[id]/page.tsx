import { requireRole } from "@/lib/permissions";
import { AttendanceSheet } from "@/components/teaching/attendance-sheet";
export default async function Page({ params }: { params: Promise<{ id: string }> }) { return <AttendanceSheet s={await requireRole("teacher")} id={(await params).id} />; }
