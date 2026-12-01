import { requireRole } from "@/lib/permissions";
import { SubmissionsView } from "@/components/teaching/submissions-view";
export default async function Page({ params }: { params: Promise<{ id: string }> }) { return <SubmissionsView s={await requireRole("teacher")} id={(await params).id} />; }
