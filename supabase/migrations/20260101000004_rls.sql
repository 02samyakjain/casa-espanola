-- RLS helpers (SECURITY DEFINER avoids recursive policy evaluation)
create or replace function has_role(r app_role) returns boolean language sql stable security definer set search_path = public as
$$ select exists (select 1 from user_roles where user_id = auth.uid() and role = r) $$;
create or replace function is_admin() returns boolean language sql stable security definer set search_path = public as $$ select has_role('admin') $$;
create or replace function my_student_id() returns uuid language sql stable security definer set search_path = public as
$$ select id from students where profile_id = auth.uid() $$;
create or replace function my_teacher_id() returns uuid language sql stable security definer set search_path = public as
$$ select id from teachers where profile_id = auth.uid() $$;
create or replace function teaches_batch(b uuid) returns boolean language sql stable security definer set search_path = public as
$$ select exists (select 1 from batches where id = b and teacher_id = my_teacher_id()) $$;
create or replace function in_batch(b uuid) returns boolean language sql stable security definer set search_path = public as
$$ select exists (select 1 from batch_students where batch_id = b and student_id = my_student_id()) $$;
-- can the current user see this student? (self, parent, teacher of shared batch, admin)
create or replace function can_view_student(s uuid) returns boolean language sql stable security definer set search_path = public as $$
  select is_admin()
    or s = my_student_id()
    or exists (select 1 from parent_students ps join parents p on p.id = ps.parent_id where ps.student_id = s and p.profile_id = auth.uid())
    or exists (select 1 from batch_students bs join batches b on b.id = bs.batch_id where bs.student_id = s and b.teacher_id = my_teacher_id())
$$;

do $$ declare t text; begin
  for t in select tablename from pg_tables where schemaname='public' loop
    execute format('alter table %I enable row level security', t);
    -- admins: full access everywhere
    execute format('create policy admin_all on %I for all using (is_admin()) with check (is_admin())', t);
  end loop;
end $$;

-- identity
create policy profiles_self on profiles for select using (id = auth.uid());
create policy profiles_self_upd on profiles for update using (id = auth.uid()) with check (id = auth.uid() and is_active);
create policy profiles_teacher_sees_students on profiles for select using (
  exists (select 1 from students s where s.profile_id = profiles.id and can_view_student(s.id)));
create policy roles_self on user_roles for select using (user_id = auth.uid());   -- no client writes
create policy students_view on students for select using (can_view_student(id));
create policy teachers_public on teachers for select using (public_profile or profile_id = auth.uid());
create policy parents_self on parents for select using (profile_id = auth.uid());
create policy ps_parent on parent_students for select using (exists (select 1 from parents p where p.id = parent_id and p.profile_id = auth.uid()));

-- catalogue (published courses public, incl. anon)
create policy courses_read on courses for select using (is_published);
create policy modules_read on course_modules for select using (exists (select 1 from courses c where c.id = course_id and c.is_published));
create policy lessons_read on lessons for select using (exists (select 1 from course_modules m join courses c on c.id = m.course_id where m.id = module_id and c.is_published));

-- batches
create policy batches_teacher on batches for select using (teacher_id = my_teacher_id());
create policy batches_student on batches for select using (in_batch(id));
create policy batches_parent on batches for select using (exists (select 1 from batch_students bs where bs.batch_id = batches.id and can_view_student(bs.student_id)));
create policy bs_view on batch_students for select using (can_view_student(student_id) or teaches_batch(batch_id));

-- sessions & attendance
create policy sessions_read on class_sessions for select using (teaches_batch(batch_id) or in_batch(batch_id)
  or exists (select 1 from batch_students bs where bs.batch_id = class_sessions.batch_id and can_view_student(bs.student_id)));
create policy sessions_teacher_write on class_sessions for all using (teaches_batch(batch_id)) with check (teaches_batch(batch_id));
create policy att_read on attendance for select using (can_view_student(student_id));
create policy att_teacher_write on attendance for all
  using (exists (select 1 from class_sessions s where s.id = session_id and teaches_batch(s.batch_id)))
  with check (exists (select 1 from class_sessions s where s.id = session_id and teaches_batch(s.batch_id)));

-- materials: only published + assigned batch (or teacher with upload right)
create policy mat_student on materials for select using (is_published and exists (
  select 1 from material_batches mb where mb.material_id = materials.id and in_batch(mb.batch_id)));
create policy mat_teacher on materials for all using (
  exists (select 1 from teachers t where t.profile_id = auth.uid() and t.can_upload_materials) and uploaded_by = auth.uid())
  with check (uploaded_by = auth.uid());
create policy matb_read on material_batches for select using (in_batch(batch_id) or teaches_batch(batch_id));
create policy matb_teacher on material_batches for all using (teaches_batch(batch_id)) with check (teaches_batch(batch_id));

-- homework
create policy asg_read on assignments for select using (in_batch(batch_id) or teaches_batch(batch_id)
  or exists (select 1 from batch_students bs where bs.batch_id = assignments.batch_id and can_view_student(bs.student_id)));
create policy asg_teacher on assignments for all using (teaches_batch(batch_id)) with check (teaches_batch(batch_id));
create policy sub_read on submissions for select using (can_view_student(student_id));
create policy sub_student_ins on submissions for insert with check (student_id = my_student_id() and status in ('submitted','late'));
create policy sub_student_upd on submissions for update using (student_id = my_student_id() and status = 'returned')
  with check (student_id = my_student_id() and status in ('submitted','late'));
create policy sub_teacher on submissions for update using (exists (select 1 from assignments a where a.id = assignment_id and teaches_batch(a.batch_id)));
create policy fb_read on submission_feedback for select using (exists (select 1 from submissions s where s.id = submission_id and can_view_student(s.student_id)));
create policy fb_teacher on submission_feedback for all using (teacher_id = my_teacher_id()) with check (teacher_id = my_teacher_id());

-- quizzes: questions visible, answer keys NEVER to students/parents
create policy quiz_read on quizzes for select using (in_batch(batch_id) or teaches_batch(batch_id));
create policy quiz_teacher on quizzes for all using (teaches_batch(batch_id)) with check (teaches_batch(batch_id));
create policy q_read on questions for select using (exists (select 1 from quizzes z where z.id = quiz_id and (in_batch(z.batch_id) or teaches_batch(z.batch_id))));
create policy q_teacher on questions for all using (exists (select 1 from quizzes z where z.id = quiz_id and teaches_batch(z.batch_id)))
  with check (exists (select 1 from quizzes z where z.id = quiz_id and teaches_batch(z.batch_id)));
create policy key_teacher on question_answer_keys for all using (exists (select 1 from questions q join quizzes z on z.id = q.quiz_id where q.id = question_id and teaches_batch(z.batch_id)))
  with check (exists (select 1 from questions q join quizzes z on z.id = q.quiz_id where q.id = question_id and teaches_batch(z.batch_id)));
-- (students have no policy on question_answer_keys; server grades with the service role)
create policy att_quiz_read on quiz_attempts for select using (can_view_student(student_id));
create policy ans_read on quiz_answers for select using (exists (select 1 from quiz_attempts a join quizzes z on z.id = a.quiz_id
  where a.id = attempt_id and can_view_student(a.student_id) and (not (a.student_id = my_student_id()) or coalesce(z.results_release_at, 'infinity') <= now())));

-- speaking
create policy spk_task_read on speaking_tasks for select using (in_batch(batch_id) or teaches_batch(batch_id));
create policy spk_task_teacher on speaking_tasks for all using (teaches_batch(batch_id)) with check (teaches_batch(batch_id));
create policy spk_sub_read on speaking_submissions for select using (can_view_student(student_id));
create policy spk_sub_ins on speaking_submissions for insert with check (student_id = my_student_id());
create policy spk_fb_read on speaking_feedback for select using (exists (select 1 from speaking_submissions s where s.id = submission_id and can_view_student(s.student_id)));
create policy spk_fb_teacher on speaking_feedback for all using (teacher_id = my_teacher_id()) with check (teacher_id = my_teacher_id());

-- finance: read-only for students/parents. Writes happen server-side (service role) or by admin policy.
create policy inv_read on student_invoices for select using (can_view_student(student_id) and not (my_teacher_id() is not null and not is_admin() and student_id <> coalesce(my_student_id(), gen_random_uuid())));
create policy items_read on invoice_items for select using (exists (select 1 from student_invoices i where i.id = invoice_id and i.student_id in (select id from students where can_view_student(id)) and (i.student_id = my_student_id() or exists (select 1 from parent_students ps join parents p on p.id=ps.parent_id where ps.student_id=i.student_id and p.profile_id=auth.uid()))));
create policy pay_read on payments for select using (student_id = my_student_id() or exists (select 1 from parent_students ps join parents p on p.id=ps.parent_id where ps.student_id=payments.student_id and p.profile_id=auth.uid()));
create policy rcpt_read on payment_receipts for select using (exists (select 1 from payments p where p.id = payment_id and (p.student_id = my_student_id() or exists (select 1 from parent_students ps join parents pr on pr.id=ps.parent_id where ps.student_id=p.student_id and pr.profile_id=auth.uid()))));
-- payment_transactions, webhook_events, fee_reminders, audit_logs, leads, lead_activities: admin only (+ service role)

-- comms
create policy ann_read on announcements for select using (auth.uid() is not null and exists (
  select 1 from announcement_targets t where t.announcement_id = id and (has_role(t.role) or (t.batch_id is not null and (in_batch(t.batch_id) or teaches_batch(t.batch_id))))));
create policy annt_read on announcement_targets for select using (auth.uid() is not null);
create policy notif_self on notifications for select using (user_id = auth.uid());
create policy notif_self_read on notifications for update using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy prefs_self on notification_preferences for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- certificates: only approved ones visible to owner/parent; public verify goes through a narrow function
create policy cert_read on certificates for select using (approved_at is not null and can_view_student(student_id));
create or replace function verify_certificate(p_no text) returns table (student_name text, level course_level, completion_date date, certificate_no text)
language sql stable security definer set search_path = public as $$
  select p.full_name, c.level, c.completion_date, c.certificate_no from certificates c
  join students s on s.id = c.student_id join profiles p on p.id = s.profile_id
  where c.certificate_no = p_no and c.approved_at is not null $$;
grant execute on function verify_certificate(text) to anon, authenticated;

-- demo bookings/leads: public insert goes through server route (service role) with validation + rate limit.

-- new auth user -> profile (default role student is granted server-side, never from client metadata)
create or replace function handle_new_user() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into profiles (id, full_name, email) values (new.id, coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email,'@',1)), new.email);
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function handle_new_user();
