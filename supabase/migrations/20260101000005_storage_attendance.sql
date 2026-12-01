-- Private storage buckets. NO storage.objects policies are created on purpose:
-- browsers can only upload through short-lived signed upload URLs minted by the server,
-- and read only through signed download URLs minted after a permission check.
do $$ begin
  if exists (select 1 from information_schema.schemata where schema_name = 'storage') then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
      ('materials',   'materials',   false, 104857600, array['application/pdf','application/vnd.openxmlformats-officedocument.wordprocessingml.document','application/vnd.openxmlformats-officedocument.presentationml.presentation','image/png','image/jpeg','image/webp','image/gif','audio/mpeg','audio/wav','audio/x-wav','audio/mp4','audio/x-m4a','audio/ogg','audio/webm','video/mp4','video/webm','video/quicktime']),
      ('reference',   'reference',   false, 26214400,  array['application/pdf','application/vnd.openxmlformats-officedocument.wordprocessingml.document','image/png','image/jpeg','image/webp','audio/mpeg','audio/wav','audio/mp4','audio/webm']),
      ('submissions', 'submissions', false, 26214400,  array['application/pdf','application/vnd.openxmlformats-officedocument.wordprocessingml.document','image/png','image/jpeg','image/webp','audio/mpeg','audio/wav','audio/x-wav','audio/mp4','audio/x-m4a','audio/ogg','audio/webm'])
    on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
  end if;
end $$;

-- Attendance % per student per batch. "Attended" = present + late. security_invoker => caller's RLS applies.
create view student_attendance_summary with (security_invoker = true) as
select a.student_id, cs.batch_id,
       count(*)::int as total_sessions,
       (count(*) filter (where a.status in ('present','late')))::int as attended,
       round(100.0 * count(*) filter (where a.status in ('present','late')) / nullif(count(*),0), 1) as percentage
from attendance a join class_sessions cs on cs.id = a.session_id
group by a.student_id, cs.batch_id;

create index if not exists materials_lesson_idx on materials(lesson_id);
create index if not exists submissions_assignment_idx on submissions(assignment_id);
create index if not exists notifications_unread_idx on notifications(user_id) where read_at is null;
