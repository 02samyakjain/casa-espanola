import { requireRole } from "@/lib/permissions";
import { SpeakingView } from "@/components/speaking/speaking-view";
export default async function Page() { return <SpeakingView s={await requireRole("teacher")} base="/teacher" />; }
