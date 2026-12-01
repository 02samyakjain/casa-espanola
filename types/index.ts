export type AppRole = "admin" | "teacher" | "student" | "parent";
export type CourseLevel = "A1" | "A2" | "B1" | "B2";
export type DeliveryMode = "online" | "offline" | "hybrid";
export interface Course {
  id: string; slug: string; name: string; level: CourseLevel; description: string | null;
  syllabus: string | null; duration_weeks: number; fee_amount: number; is_sample: boolean;
}
