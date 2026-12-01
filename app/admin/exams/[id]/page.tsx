import { requireRole } from "@/lib/permissions";
import { ExamManage } from "@/components/exams/exam-manage";
export default async function Page({ params }: { params: Promise<{ id: string }> }) { return <ExamManage s={await requireRole("admin")} id={(await params).id} base="/admin" />; }
