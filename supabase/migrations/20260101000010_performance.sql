-- =====================================================================================
-- Stage 8 performance: make row-level security cheap.
-- Problem (measured on 2,000 students / 100k attendance rows): policies called multi-query helper functions ONCE PER ROW,
-- so a student loading their own submissions took 6.5 s and a parent's attendance summary 6.8 s.
-- Fix: row-independent checks become (SELECT ...) so Postgres evaluates them once per query, and the per-row
-- "can this user see student X / batch Y?" checks become set membership against sets computed once per query.
-- The set functions are exact equivalents of can_view_student / in_batch / teaches_batch; the full RLS test suite re-runs unchanged.
-- The policy section was generated from the live policy definitions by scripts/gen-perf-migration.py, then reviewed.
-- =====================================================================================
create or replace function my_batches() returns setof uuid language sql stable security definer set search_path = public as
$$ select batch_id from batch_students where student_id = my_student_id() $$;
create or replace function taught_batches() returns setof uuid language sql stable security definer set search_path = public as
$$ select id from batches where teacher_id = my_teacher_id() $$;
create or replace function visible_students() returns setof uuid language sql stable security definer set search_path = public as $$
  select id from students where is_admin()
  union select my_student_id() where my_student_id() is not null
  union select ps.student_id from parent_students ps join parents p on p.id = ps.parent_id where p.profile_id = auth.uid()
  union select bs.student_id from batch_students bs join batches b on b.id = bs.batch_id where b.teacher_id = my_teacher_id() $$;
grant execute on function my_batches(), taught_batches(), visible_students() to authenticated;

-- ---------- policies, rewritten ----------
alter policy "admin_all" on public.announcement_targets using ((SELECT is_admin())) with check ((SELECT is_admin()));
alter policy "annt_read" on public.announcement_targets using (((SELECT auth.uid()) IS NOT NULL));
alter policy "admin_all" on public.announcements using ((SELECT is_admin())) with check ((SELECT is_admin()));
alter policy "ann_read" on public.announcements using ((((SELECT auth.uid()) IS NOT NULL) AND (EXISTS ( SELECT 1
   FROM announcement_targets t
  WHERE ((t.announcement_id = announcements.id) AND (((t.role IS NOT NULL) AND has_role(t.role)) OR ((t.batch_id IS NOT NULL) AND ((t.batch_id IN (SELECT taught_batches())) OR (EXISTS ( SELECT 1
           FROM batch_students bs
          WHERE ((bs.batch_id = t.batch_id) AND (bs.student_id IN (SELECT visible_students())))))))))))));
alter policy "admin_all" on public.assignments using ((SELECT is_admin())) with check ((SELECT is_admin()));
alter policy "asg_read" on public.assignments using (((batch_id IN (SELECT my_batches())) OR (batch_id IN (SELECT taught_batches())) OR (EXISTS ( SELECT 1
   FROM batch_students bs
  WHERE ((bs.batch_id = assignments.batch_id) AND (bs.student_id IN (SELECT visible_students())))))));
alter policy "asg_teacher" on public.assignments using ((batch_id IN (SELECT taught_batches()))) with check ((batch_id IN (SELECT taught_batches())));
alter policy "admin_all" on public.attendance using ((SELECT is_admin())) with check ((SELECT is_admin()));
alter policy "att_read" on public.attendance using ((student_id IN (SELECT visible_students())));
alter policy "att_teacher_write" on public.attendance using ((EXISTS ( SELECT 1
   FROM class_sessions s
  WHERE ((s.id = attendance.session_id) AND (s.batch_id IN (SELECT taught_batches())))))) with check ((EXISTS ( SELECT 1
   FROM class_sessions s
  WHERE ((s.id = attendance.session_id) AND (s.batch_id IN (SELECT taught_batches()))))));
alter policy "admin_all" on public.audit_logs using ((SELECT is_admin())) with check ((SELECT is_admin()));
alter policy "admin_all" on public.batch_students using ((SELECT is_admin())) with check ((SELECT is_admin()));
alter policy "bs_view" on public.batch_students using (((student_id IN (SELECT visible_students())) OR (batch_id IN (SELECT taught_batches()))));
alter policy "admin_all" on public.batches using ((SELECT is_admin())) with check ((SELECT is_admin()));
alter policy "batches_parent" on public.batches using ((EXISTS ( SELECT 1
   FROM batch_students bs
  WHERE ((bs.batch_id = batches.id) AND (bs.student_id IN (SELECT visible_students()))))));
alter policy "batches_student" on public.batches using ((id IN (SELECT my_batches())));
alter policy "batches_teacher" on public.batches using ((teacher_id = (SELECT my_teacher_id())));
alter policy "admin_all" on public.certificates using ((SELECT is_admin())) with check ((SELECT is_admin()));
alter policy "cert_read" on public.certificates using (((approved_at IS NOT NULL) AND (student_id IN (SELECT visible_students()))));
alter policy "admin_all" on public.class_sessions using ((SELECT is_admin())) with check ((SELECT is_admin()));
alter policy "sessions_read" on public.class_sessions using (((batch_id IN (SELECT taught_batches())) OR (batch_id IN (SELECT my_batches())) OR (EXISTS ( SELECT 1
   FROM batch_students bs
  WHERE ((bs.batch_id = class_sessions.batch_id) AND (bs.student_id IN (SELECT visible_students())))))));
alter policy "sessions_teacher_write" on public.class_sessions using ((batch_id IN (SELECT taught_batches()))) with check ((batch_id IN (SELECT taught_batches())));
alter policy "admin_all" on public.course_modules using ((SELECT is_admin())) with check ((SELECT is_admin()));
alter policy "admin_all" on public.courses using ((SELECT is_admin())) with check ((SELECT is_admin()));
alter policy "admin_all" on public.demo_bookings using ((SELECT is_admin())) with check ((SELECT is_admin()));
alter policy "admin_all" on public.fee_reminders using ((SELECT is_admin())) with check ((SELECT is_admin()));
alter policy "admin_all" on public.invoice_items using ((SELECT is_admin())) with check ((SELECT is_admin()));
alter policy "items_read" on public.invoice_items using ((EXISTS ( SELECT 1
   FROM student_invoices i
  WHERE ((i.id = invoice_items.invoice_id) AND (i.student_id IN ( SELECT students.id
           FROM students
          WHERE (students.id IN (SELECT visible_students())))) AND ((i.student_id = (SELECT my_student_id())) OR (EXISTS ( SELECT 1
           FROM (parent_students ps
             JOIN parents p ON ((p.id = ps.parent_id)))
          WHERE ((ps.student_id = i.student_id) AND (p.profile_id = (SELECT auth.uid()))))))))));
alter policy "admin_all" on public.lead_activities using ((SELECT is_admin())) with check ((SELECT is_admin()));
alter policy "admin_all" on public.leads using ((SELECT is_admin())) with check ((SELECT is_admin()));
alter policy "admin_all" on public.lessons using ((SELECT is_admin())) with check ((SELECT is_admin()));
alter policy "admin_all" on public.material_batches using ((SELECT is_admin())) with check ((SELECT is_admin()));
alter policy "matb_read" on public.material_batches using (((batch_id IN (SELECT my_batches())) OR (batch_id IN (SELECT taught_batches()))));
alter policy "matb_teacher" on public.material_batches using ((batch_id IN (SELECT taught_batches()))) with check ((batch_id IN (SELECT taught_batches())));
alter policy "admin_all" on public.materials using ((SELECT is_admin())) with check ((SELECT is_admin()));
alter policy "mat_student" on public.materials using ((is_published AND (EXISTS ( SELECT 1
   FROM material_batches mb
  WHERE ((mb.material_id = materials.id) AND (mb.batch_id IN (SELECT my_batches())))))));
alter policy "mat_teacher" on public.materials using (((EXISTS ( SELECT 1
   FROM teachers t
  WHERE ((t.profile_id = (SELECT auth.uid())) AND t.can_upload_materials))) AND (uploaded_by = (SELECT auth.uid())))) with check ((uploaded_by = (SELECT auth.uid())));
alter policy "mat_teacher_batch" on public.materials using ((EXISTS ( SELECT 1
   FROM material_batches mb
  WHERE ((mb.material_id = materials.id) AND (mb.batch_id IN (SELECT taught_batches()))))));
alter policy "admin_all" on public.notification_preferences using ((SELECT is_admin())) with check ((SELECT is_admin()));
alter policy "prefs_self" on public.notification_preferences using ((user_id = (SELECT auth.uid()))) with check ((user_id = (SELECT auth.uid())));
alter policy "admin_all" on public.notifications using ((SELECT is_admin())) with check ((SELECT is_admin()));
alter policy "notif_self" on public.notifications using ((user_id = (SELECT auth.uid())));
alter policy "notif_self_read" on public.notifications using ((user_id = (SELECT auth.uid()))) with check ((user_id = (SELECT auth.uid())));
alter policy "admin_all" on public.parent_students using ((SELECT is_admin())) with check ((SELECT is_admin()));
alter policy "ps_parent" on public.parent_students using ((EXISTS ( SELECT 1
   FROM parents p
  WHERE ((p.id = parent_students.parent_id) AND (p.profile_id = (SELECT auth.uid()))))));
alter policy "admin_all" on public.parents using ((SELECT is_admin())) with check ((SELECT is_admin()));
alter policy "parents_self" on public.parents using ((profile_id = (SELECT auth.uid())));
alter policy "admin_all" on public.payment_receipts using ((SELECT is_admin())) with check ((SELECT is_admin()));
alter policy "rcpt_read" on public.payment_receipts using ((EXISTS ( SELECT 1
   FROM payments p
  WHERE ((p.id = payment_receipts.payment_id) AND ((p.student_id = (SELECT my_student_id())) OR (EXISTS ( SELECT 1
           FROM (parent_students ps
             JOIN parents pr ON ((pr.id = ps.parent_id)))
          WHERE ((ps.student_id = p.student_id) AND (pr.profile_id = (SELECT auth.uid()))))))))));
alter policy "admin_all" on public.payment_transactions using ((SELECT is_admin())) with check ((SELECT is_admin()));
alter policy "admin_all" on public.payments using ((SELECT is_admin())) with check ((SELECT is_admin()));
alter policy "pay_read" on public.payments using (((student_id = (SELECT my_student_id())) OR (EXISTS ( SELECT 1
   FROM (parent_students ps
     JOIN parents p ON ((p.id = ps.parent_id)))
  WHERE ((ps.student_id = payments.student_id) AND (p.profile_id = (SELECT auth.uid())))))));
alter policy "admin_all" on public.profiles using ((SELECT is_admin())) with check ((SELECT is_admin()));
alter policy "profiles_self" on public.profiles using ((id = (SELECT auth.uid())));
alter policy "profiles_self_upd" on public.profiles using ((id = (SELECT auth.uid()))) with check (((id = (SELECT auth.uid())) AND is_active));
alter policy "profiles_teacher_sees_students" on public.profiles using ((EXISTS ( SELECT 1
   FROM students s
  WHERE ((s.profile_id = profiles.id) AND (s.id IN (SELECT visible_students()))))));
alter policy "admin_all" on public.question_answer_keys using ((SELECT is_admin())) with check ((SELECT is_admin()));
alter policy "key_teacher" on public.question_answer_keys using ((EXISTS ( SELECT 1
   FROM (questions q
     JOIN quizzes z ON ((z.id = q.quiz_id)))
  WHERE ((q.id = question_answer_keys.question_id) AND (z.batch_id IN (SELECT taught_batches())))))) with check ((EXISTS ( SELECT 1
   FROM (questions q
     JOIN quizzes z ON ((z.id = q.quiz_id)))
  WHERE ((q.id = question_answer_keys.question_id) AND (z.batch_id IN (SELECT taught_batches()))))));
alter policy "admin_all" on public.questions using ((SELECT is_admin())) with check ((SELECT is_admin()));
alter policy "q_teacher" on public.questions using ((EXISTS ( SELECT 1
   FROM quizzes z
  WHERE ((z.id = questions.quiz_id) AND (z.batch_id IN (SELECT taught_batches())))))) with check ((EXISTS ( SELECT 1
   FROM quizzes z
  WHERE ((z.id = questions.quiz_id) AND (z.batch_id IN (SELECT taught_batches()))))));
alter policy "admin_all" on public.quiz_answers using ((SELECT is_admin())) with check ((SELECT is_admin()));
alter policy "ans_read" on public.quiz_answers using ((EXISTS ( SELECT 1
   FROM (quiz_attempts a
     JOIN quizzes z ON ((z.id = a.quiz_id)))
  WHERE ((a.id = quiz_answers.attempt_id) AND ((z.batch_id IN (SELECT taught_batches())) OR ((a.student_id IN (SELECT visible_students())) AND quiz_released(a.quiz_id)))))));
alter policy "admin_all" on public.quiz_attempts using ((SELECT is_admin())) with check ((SELECT is_admin()));
alter policy "att_quiz_read" on public.quiz_attempts using (((EXISTS ( SELECT 1
   FROM quizzes z
  WHERE ((z.id = quiz_attempts.quiz_id) AND (z.batch_id IN (SELECT taught_batches()))))) OR ((student_id IN (SELECT visible_students())) AND quiz_released(quiz_id))));
alter policy "admin_all" on public.quizzes using ((SELECT is_admin())) with check ((SELECT is_admin()));
alter policy "quiz_read" on public.quizzes using (((batch_id IN (SELECT taught_batches())) OR (is_published AND ((batch_id IN (SELECT my_batches())) OR (EXISTS ( SELECT 1
   FROM batch_students bs
  WHERE ((bs.batch_id = quizzes.batch_id) AND (bs.student_id IN (SELECT visible_students())))))))));
alter policy "quiz_teacher" on public.quizzes using ((batch_id IN (SELECT taught_batches()))) with check ((batch_id IN (SELECT taught_batches())));
alter policy "admin_all" on public.speaking_feedback using ((SELECT is_admin())) with check ((SELECT is_admin()));
alter policy "spk_fb_read" on public.speaking_feedback using ((EXISTS ( SELECT 1
   FROM speaking_submissions s
  WHERE ((s.id = speaking_feedback.submission_id) AND (s.student_id IN (SELECT visible_students()))))));
alter policy "spk_fb_teacher" on public.speaking_feedback using ((teacher_id = (SELECT my_teacher_id()))) with check ((teacher_id = (SELECT my_teacher_id())));
alter policy "admin_all" on public.speaking_submissions using ((SELECT is_admin())) with check ((SELECT is_admin()));
alter policy "spk_sub_ins" on public.speaking_submissions with check (((student_id = (SELECT my_student_id())) AND (EXISTS ( SELECT 1
   FROM speaking_tasks t
  WHERE ((t.id = speaking_submissions.task_id) AND (t.batch_id IN (SELECT my_batches())))))));
alter policy "spk_sub_read" on public.speaking_submissions using ((student_id IN (SELECT visible_students())));
alter policy "admin_all" on public.speaking_tasks using ((SELECT is_admin())) with check ((SELECT is_admin()));
alter policy "spk_task_read" on public.speaking_tasks using (((batch_id IN (SELECT my_batches())) OR (batch_id IN (SELECT taught_batches()))));
alter policy "spk_task_teacher" on public.speaking_tasks using ((batch_id IN (SELECT taught_batches()))) with check ((batch_id IN (SELECT taught_batches())));
alter policy "admin_all" on public.student_invoices using ((SELECT is_admin())) with check ((SELECT is_admin()));
alter policy "inv_read" on public.student_invoices using (((student_id IN (SELECT visible_students())) AND (NOT (((SELECT my_teacher_id()) IS NOT NULL) AND (NOT (SELECT is_admin())) AND (student_id <> COALESCE((SELECT my_student_id()), gen_random_uuid()))))));
alter policy "admin_all" on public.students using ((SELECT is_admin())) with check ((SELECT is_admin()));
alter policy "students_view" on public.students using ((id IN (SELECT visible_students())));
alter policy "admin_all" on public.submission_feedback using ((SELECT is_admin())) with check ((SELECT is_admin()));
alter policy "fb_read" on public.submission_feedback using ((EXISTS ( SELECT 1
   FROM submissions s
  WHERE ((s.id = submission_feedback.submission_id) AND (s.student_id IN (SELECT visible_students()))))));
alter policy "fb_teacher" on public.submission_feedback using ((teacher_id = (SELECT my_teacher_id()))) with check ((teacher_id = (SELECT my_teacher_id())));
alter policy "admin_all" on public.submissions using ((SELECT is_admin())) with check ((SELECT is_admin()));
alter policy "sub_read" on public.submissions using ((student_id IN (SELECT visible_students())));
alter policy "sub_student_ins" on public.submissions with check (((student_id = (SELECT my_student_id())) AND (status = ANY (ARRAY['submitted'::submission_status, 'late'::submission_status]))));
alter policy "sub_student_upd" on public.submissions using (((student_id = (SELECT my_student_id())) AND (status = 'returned'::submission_status))) with check (((student_id = (SELECT my_student_id())) AND (status = ANY (ARRAY['submitted'::submission_status, 'late'::submission_status]))));
alter policy "sub_teacher" on public.submissions using ((EXISTS ( SELECT 1
   FROM assignments a
  WHERE ((a.id = submissions.assignment_id) AND (a.batch_id IN (SELECT taught_batches()))))));
alter policy "admin_all" on public.teachers using ((SELECT is_admin())) with check ((SELECT is_admin()));
alter policy "teachers_public" on public.teachers using ((public_profile OR (profile_id = (SELECT auth.uid()))));
alter policy "admin_all" on public.user_roles using ((SELECT is_admin())) with check ((SELECT is_admin()));
alter policy "roles_self" on public.user_roles using ((user_id = (SELECT auth.uid())));
alter policy "admin_all" on public.webhook_events using ((SELECT is_admin())) with check ((SELECT is_admin()));

-- ---------- indexes for foreign keys / filters that were missing ----------
create index if not exists invoice_items_invoice_idx on invoice_items(invoice_id);
create index if not exists payments_student_idx on payments(student_id);
create index if not exists quiz_attempts_student_idx on quiz_attempts(student_id);
create index if not exists questions_quiz_idx on questions(quiz_id, position);
create index if not exists submission_feedback_sub_idx on submission_feedback(submission_id);
create index if not exists speaking_submissions_student_idx on speaking_submissions(student_id, task_id);
create index if not exists speaking_feedback_sub_idx on speaking_feedback(submission_id);
create index if not exists material_batches_batch_idx on material_batches(batch_id);
create index if not exists announcement_targets_ann_idx on announcement_targets(announcement_id);
create index if not exists announcement_targets_batch_idx on announcement_targets(batch_id);
create index if not exists lead_activities_lead_idx on lead_activities(lead_id, created_at desc);
create index if not exists certificates_student_idx on certificates(student_id);
create index if not exists notifications_inapp_idx on notifications(user_id, created_at desc) where channel = 'in_app';

-- ---------- analytics: single-pass aggregates instead of per-row subqueries ----------
create or replace function analytics_fee_aging()
returns table (bucket text, invoices int, amount numeric) language plpgsql stable security definer set search_path = public as $$
declare today date := (now() at time zone 'Asia/Kolkata')::date;
begin
  if not is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  return query
  with open_inv as (select i.id, i.total_amount, i.amount_paid from student_invoices i where i.status in ('pending','partially_paid','overdue')),
  it as (select ii.invoice_id, ii.due_date, ii.amount, sum(ii.amount) over (partition by ii.invoice_id order by ii.due_date, ii.id) as cum from invoice_items ii join open_inv o on o.id = ii.invoice_id),
  od as (select o.id, o.total_amount - o.amount_paid as outstanding,
           greatest(coalesce(sum(it.amount) filter (where it.due_date < today), 0) - o.amount_paid, 0) as overdue_amt,
           min(it.due_date) filter (where it.cum > o.amount_paid and it.due_date < today) as oldest
         from open_inv o left join it on it.invoice_id = o.id group by o.id, o.total_amount, o.amount_paid),
  b as (select case when overdue_amt = 0 then '0 Not yet due' when today - oldest <= 30 then '1 Overdue 1-30 days' when today - oldest <= 60 then '2 Overdue 31-60 days' else '3 Overdue 60+ days' end as bucket,
               case when overdue_amt = 0 then outstanding else overdue_amt end as amt from od)
  select substr(b.bucket, 3), count(*)::int, sum(b.amt) from b group by b.bucket order by b.bucket;
end $$;

create or replace function analytics_batch_health()
returns table (batch_id uuid, batch_name text, level text, teacher text, enrolled int, capacity int, attendance_pct numeric, homework_pct numeric, exam_avg_pct numeric)
language plpgsql stable security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  return query
  with enr as (select bs.batch_id, count(*)::int n from batch_students bs group by bs.batch_id),
  att as (select cs.batch_id, round(100.0 * count(*) filter (where a.status in ('present','late')) / nullif(count(*), 0), 1) pct from attendance a join class_sessions cs on cs.id = a.session_id group by cs.batch_id),
  asg as (select x.batch_id, count(*)::int n from assignments x group by x.batch_id),
  sub as (select x.batch_id, count(*)::int n from submissions s join assignments x on x.id = s.assignment_id where s.status <> 'pending' group by x.batch_id),
  ex as (select z.batch_id, round(avg(100.0 * qa.score / nullif(z.total_marks, 0)), 1) pct from quiz_attempts qa join quizzes z on z.id = qa.quiz_id where qa.submitted_at is not null group by z.batch_id)
  select b.id, b.name, c.level::text, pr.full_name, coalesce(enr.n, 0), b.capacity, att.pct,
         round(100.0 * coalesce(sub.n, 0) / nullif(coalesce(asg.n, 0) * coalesce(enr.n, 0), 0), 1), ex.pct
  from batches b join courses c on c.id = b.course_id left join teachers t on t.id = b.teacher_id left join profiles pr on pr.id = t.profile_id
  left join enr on enr.batch_id = b.id left join att on att.batch_id = b.id left join asg on asg.batch_id = b.id left join sub on sub.batch_id = b.id left join ex on ex.batch_id = b.id
  where b.status in ('planned','active') order by b.start_date desc;
end $$;

-- ---------- second pass (found by re-measuring) ----------
-- A FOR ALL teacher policy also applies to SELECT. On attendance (100k rows) its per-row join to class_sessions forced a scan of every row
-- for every student read (650 ms). Teachers read attendance through att_read already, so the write policy is split by command.
drop policy att_teacher_write on attendance;
create policy att_teacher_ins on attendance for insert with check (exists (select 1 from class_sessions s where s.id = session_id and s.batch_id in (select taught_batches())));
create policy att_teacher_upd on attendance for update using (exists (select 1 from class_sessions s where s.id = session_id and s.batch_id in (select taught_batches())))
  with check (exists (select 1 from class_sessions s where s.id = session_id and s.batch_id in (select taught_batches())));
create policy att_teacher_del on attendance for delete using (exists (select 1 from class_sessions s where s.id = session_id and s.batch_id in (select taught_batches())));

-- Exam attempts/answers: one set of readable attempts computed once, instead of two correlated checks per row.
create or replace function readable_attempts() returns setof uuid language sql stable security definer set search_path = public as $$
  select a.id from quiz_attempts a join quizzes z on z.id = a.quiz_id
  where z.batch_id in (select taught_batches())
     or (a.student_id in (select visible_students()) and z.results_release_at is not null and z.results_release_at <= now()) $$;
grant execute on function readable_attempts() to authenticated;
alter policy att_quiz_read on quiz_attempts using (id in (select readable_attempts()));
alter policy ans_read on quiz_answers using (attempt_id in (select readable_attempts()));

-- Invoice items are visible exactly when their invoice is (the invoice policy already encodes self / parent / admin).
alter policy items_read on invoice_items using (invoice_id in (select id from student_invoices));

-- ---------- integrity: attendance can only be recorded for students enrolled in the class's batch ----------
create or replace function attendance_roster_guard() returns trigger language plpgsql as $$
begin
  if not exists (select 1 from class_sessions cs join batch_students bs on bs.batch_id = cs.batch_id where cs.id = new.session_id and bs.student_id = new.student_id) then
    raise exception 'Student is not enrolled in this class''s batch';
  end if;
  return new;
end $$;
create trigger attendance_roster_guard_t before insert or update of session_id, student_id on attendance for each row execute function attendance_roster_guard();
