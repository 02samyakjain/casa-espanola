import { requireRole } from "@/lib/permissions";
import { GradeAttempt } from "@/components/exams/grade-attempt";
export default async function Page({ params }: { params: Promise<{ id: string; attemptId: string }> }) { const p = await params; return <GradeAttempt s={await requireRole("teacher")} quizId={p.id} attemptId={p.attemptId} base="/teacher" />; }
