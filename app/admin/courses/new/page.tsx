import { CourseForm } from "@/components/courses/course-form";
import { requireRole } from "@/lib/permissions";
export default async function NewCourse() {
  await requireRole("admin"); return <div><h1 className="mb-4 text-3xl font-bold">New course</h1><CourseForm /></div>; }
