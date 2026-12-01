-- ===== Buckets =====
do $$ begin
  if exists (select 1 from information_schema.schemata where schema_name = 'storage') then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
      ('speaking',     'speaking',     false, 26214400, array['audio/webm','audio/mp4','audio/x-m4a','audio/mpeg','audio/wav','audio/x-wav','audio/ogg']),
      ('certificates', 'certificates', false, 5242880,  array['application/pdf'])
    on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
  end if;
end $$;

-- ===== Exams =====
alter table quizzes add column is_published boolean not null default false;
alter table quizzes add column release_mode text not null default 'manual' check (release_mode in ('immediate','scheduled','manual'));
alter table quiz_attempts add column question_order jsonb not null default '[]';
alter table quiz_attempts add column deadline_at timestamptz;
alter table quiz_attempts add column graded_at timestamptz;
alter table quizzes add constraint quizzes_window_chk check (closes_at is null or opens_at is null or closes_at > opens_at);

-- Results are released only when the teacher/admin sets results_release_at in the past.
create or replace function quiz_released(q uuid) returns boolean language sql stable security definer set search_path = public as
$$ select exists (select 1 from quizzes where id = q and results_release_at is not null and results_release_at <= now()) $$;

-- Students never read questions or attempts straight from the database: the server serves a question paper only
-- during a live, timed attempt, and serves results only after release. Teachers/admins keep full access.
drop policy q_read on questions;
drop policy quiz_read on quizzes;
drop policy att_quiz_read on quiz_attempts;
drop policy ans_read on quiz_answers;
create policy quiz_read on quizzes for select using (
  teaches_batch(batch_id) or (is_published and (in_batch(batch_id)
    or exists (select 1 from batch_students bs where bs.batch_id = quizzes.batch_id and can_view_student(bs.student_id)))));
create policy att_quiz_read on quiz_attempts for select using (
  exists (select 1 from quizzes z where z.id = quiz_id and teaches_batch(z.batch_id))
  or (can_view_student(student_id) and quiz_released(quiz_id)));
create policy ans_read on quiz_answers for select using (exists (
  select 1 from quiz_attempts a join quizzes z on z.id = a.quiz_id where a.id = attempt_id
  and (teaches_batch(z.batch_id) or (can_view_student(a.student_id) and quiz_released(a.quiz_id)))));

-- ===== Speaking =====
alter table speaking_submissions add column status text not null default 'submitted' check (status in ('submitted','graded','resubmit_requested'));
drop policy spk_sub_ins on speaking_submissions;
create policy spk_sub_ins on speaking_submissions for insert with check (
  student_id = my_student_id() and exists (select 1 from speaking_tasks t where t.id = task_id and in_batch(t.batch_id)));

-- ===== Certificates =====
alter table certificates add column revoked_at timestamptz;
alter table certificates add column revoke_reason text;
-- Random suffix: numbers are not enumerable on the public verification page.
alter table certificates alter column certificate_no set default (
  'CE-CERT-' || to_char(now(),'YYYY') || '-' || lpad(nextval('certificate_seq')::text,5,'0') || '-' || upper(substr(md5(random()::text || clock_timestamp()::text),1,6)));
drop function if exists verify_certificate(text);
create function verify_certificate(p_no text) returns table (student_name text, level course_level, completion_date date, certificate_no text, valid boolean)
language sql stable security definer set search_path = public as $$
  select p.full_name, c.level, c.completion_date, c.certificate_no, (c.revoked_at is null) from certificates c
  join students s on s.id = c.student_id join profiles p on p.id = s.profile_id
  where c.certificate_no = p_no and c.approved_at is not null $$;
grant execute on function verify_certificate(text) to anon, authenticated;
