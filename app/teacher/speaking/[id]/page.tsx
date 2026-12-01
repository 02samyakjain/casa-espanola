import { requireRole } from "@/lib/permissions";
import { SpeakingReview } from "@/components/speaking/speaking-review";
export default async function Page({ params }: { params: Promise<{ id: string }> }) { return <SpeakingReview s={await requireRole("teacher")} id={(await params).id} />; }
