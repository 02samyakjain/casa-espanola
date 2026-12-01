import { requireRole } from "@/lib/permissions";
import { MaterialsView } from "@/components/teaching/materials-view";
export default async function Page() { return <MaterialsView s={await requireRole("teacher")} />; }
