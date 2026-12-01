-- =====================================================================================
-- Stage 8: database-level hardening + analytics functions
-- Principle: anything that matters for money, grades, identity or audit is enforced HERE,
-- so it holds even if someone calls the Supabase API directly with their own token.
-- =====================================================================================

-- ---------- settings + rate limiting (service role only) ----------
create table app_settings (key text primary key, value text not null, updated_by uuid, updated_at timestamptz not null default now());
alter table app_settings enable row level security;                       -- no policies: only the service role can touch it
create or replace function app_setting(k text) returns text language sql stable security definer set search_path = public as $$ select value from app_settings where key = k $$;

create table rate_limits (key text primary key, window_start timestamptz not null, hits int not null);
alter table rate_limits enable row level security;
-- Atomic fixed-window limiter shared by every serverless instance (the in-memory one cannot be).
create or replace function rate_limit_hit(p_key text, p_max int, p_window_secs int) returns boolean language plpgsql security definer set search_path = public as $$
declare h int;
begin
  insert into rate_limits (key, window_start, hits) values (p_key, now(), 1)
  on conflict (key) do update set
    hits = case when rate_limits.window_start < now() - make_interval(secs => p_window_secs) then 1 else rate_limits.hits + 1 end,
    window_start = case when rate_limits.window_start < now() - make_interval(secs => p_window_secs) then now() else rate_limits.window_start end
  returning hits into h;
  return h <= p_max;
end $$;

-- ---------- audit log is append-only ----------
create or replace function audit_immutable() returns trigger language plpgsql as $$ begin raise exception 'Audit logs are append-only'; end $$;
create trigger audit_logs_immutable before update or delete on audit_logs for each row execute function audit_immutable();
-- (For legal retention purges, a superuser can: alter table audit_logs disable trigger audit_logs_immutable;)

-- ---------- payments: state machine + four-eyes, enforced in the database ----------
create or replace function payments_guard() returns trigger language plpgsql as $$
begin
  if tg_op = 'DELETE' then
    if old.state not in ('created','failed') then raise exception 'Payments that reached verification cannot be deleted'; end if;
    return old;
  end if;
  if tg_op = 'INSERT' then
    if new.state not in ('created','pending_verification','failed') then raise exception 'A payment must start as created or pending verification'; end if;
    return new;
  end if;
  if old.state in ('verified','refunded') then
    if new.amount is distinct from old.amount or new.invoice_id is distinct from old.invoice_id or new.student_id is distinct from old.student_id or new.method is distinct from old.method then
      raise exception 'A verified payment cannot be altered'; end if;
    if new.state is distinct from old.state and not (old.state = 'verified' and new.state = 'refunded') then raise exception 'Invalid payment state change'; end if;
  end if;
  if new.state = 'verified' and old.state is distinct from 'verified' then
    if new.method = 'razorpay' then
      if auth.uid() is not null then raise exception 'Gateway payments can only be verified by the payment service'; end if;   -- logged-in users (even admins) cannot
    else
      if old.state <> 'pending_verification' then raise exception 'Only pending manual payments can be verified'; end if;
      if new.verified_by is null then raise exception 'A verifier is required'; end if;
      if new.verified_by = new.recorded_by and coalesce(app_setting('allow_self_verify'), 'false') <> 'true' then raise exception 'A payment must be verified by a different person than the one who recorded it'; end if;
    end if;
  end if;
  if new.state = 'refunded' and old.state <> 'verified' then raise exception 'Only verified payments can be refunded'; end if;
  return new;
end $$;
create trigger payments_guard_t before insert or update or delete on payments for each row execute function payments_guard();

-- ---------- invoices: balance/status are derived only by recompute_invoice() ----------
create or replace function recompute_invoice(p_invoice uuid) returns void language plpgsql security definer set search_path = public as $$
declare paid numeric; tot numeric; inv_due date; owed numeric; today date := (now() at time zone 'Asia/Kolkata')::date;
begin
  perform set_config('app.recompute', '1', true);
  select coalesce(sum(amount),0) into paid from payments where invoice_id = p_invoice and state = 'verified';
  select total_amount, due_date into tot, inv_due from student_invoices where id = p_invoice;
  if exists (select 1 from invoice_items where invoice_id = p_invoice) then
    select coalesce(sum(amount),0) into owed from invoice_items where invoice_id = p_invoice and coalesce(due_date, inv_due) < today;
  else owed := case when inv_due < today then tot else 0 end; end if;
  update student_invoices set amount_paid = paid,
    status = (case when paid >= tot then 'paid' when paid < owed then 'overdue' when paid > 0 then 'partially_paid' else 'pending' end)::invoice_status
  where id = p_invoice and status not in ('cancelled','refunded');
  perform set_config('app.recompute', '', true);
end $$;
create or replace function invoices_guard() returns trigger language plpgsql as $$
begin
  if tg_op = 'INSERT' then
    if new.amount_paid <> 0 or new.status <> 'pending' then raise exception 'New invoices start unpaid'; end if; return new;
  end if;
  if (new.amount_paid is distinct from old.amount_paid or new.status is distinct from old.status) and coalesce(current_setting('app.recompute', true), '') <> '1' then
    if not (new.status = 'cancelled' and new.amount_paid is not distinct from old.amount_paid) then raise exception 'Invoice balance and status are derived from verified payments'; end if;
    if exists (select 1 from payments where invoice_id = old.id and state in ('verified','pending_verification')) then raise exception 'An invoice with payments cannot be cancelled'; end if;
  end if;
  return new;
end $$;
create trigger invoices_guard_t before insert or update on student_invoices for each row execute function invoices_guard();

-- ---------- homework: students cannot grade themselves or fake punctuality ----------
create or replace function submissions_guard() returns trigger language plpgsql as $$
declare due timestamptz;
begin
  if my_student_id() is not null and new.student_id = my_student_id() and not is_admin() then       -- the owning student acting through the API
    select due_at into due from assignments where id = new.assignment_id;
    if tg_op = 'UPDATE' and (old.status <> 'returned' or new.assignment_id <> old.assignment_id or new.student_id <> old.student_id) then raise exception 'You can only resubmit work that was returned to you'; end if;
    new.submitted_at := now();
    new.status := case when now() > due then 'late' else 'submitted' end;
  end if;
  return new;
end $$;
create trigger submissions_guard_t before insert or update on submissions for each row execute function submissions_guard();

create or replace function speaking_guard() returns trigger language plpgsql as $$
declare last_no int; last_req boolean;
begin
  if my_student_id() is not null and new.student_id = my_student_id() and not is_admin() then
    select attempt_no, resubmission_requested into last_no, last_req from speaking_submissions where task_id = new.task_id and student_id = new.student_id order by attempt_no desc limit 1;
    if last_no is not null and not last_req then raise exception 'You have already submitted this task'; end if;
    new.attempt_no := coalesce(last_no, 0) + 1; new.status := 'submitted'; new.resubmission_requested := false; new.submitted_at := now();
  end if;
  return new;
end $$;
create trigger speaking_guard_t before insert on speaking_submissions for each row execute function speaking_guard();

-- ---------- public teacher list (profiles are private, so a narrow function serves the website) ----------
create or replace function public_teachers() returns table (id uuid, full_name text, bio text, qualifications text) language sql stable security definer set search_path = public as $$
  select t.id, p.full_name, t.bio, t.qualifications from teachers t join profiles p on p.id = t.profile_id where t.public_profile and p.is_active order by p.full_name $$;

-- ---------- analytics (admin only; callable with the admin's own session) ----------
create or replace function analytics_monthly(p_months int default 12)
returns table (month date, new_students int, new_leads int, conversions int, net_collections numeric) language plpgsql stable security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  p_months := least(greatest(p_months, 1), 36);
  return query
  with m as (select (date_trunc('month', now() at time zone 'Asia/Kolkata') - make_interval(months => g))::date as mon from generate_series(0, p_months - 1) g),
  r as (select mon, (mon::timestamp at time zone 'Asia/Kolkata') as t0, ((mon + interval '1 month')::timestamp at time zone 'Asia/Kolkata') as t1 from m)
  select r.mon,
    (select count(*)::int from students s where s.created_at >= r.t0 and s.created_at < r.t1),
    (select count(*)::int from leads l where l.created_at >= r.t0 and l.created_at < r.t1),
    (select count(*)::int from lead_activities a where a.kind = 'converted' and a.created_at >= r.t0 and a.created_at < r.t1),
    (select coalesce(sum(p.amount), 0) from payments p where p.state = 'verified' and p.verified_at >= r.t0 and p.verified_at < r.t1)
  from r order by r.mon;
end $$;

create or replace function analytics_lead_sources()
returns table (source text, total int, converted int, lost int, open int) language plpgsql stable security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  return query select l.source::text, count(*)::int, (count(*) filter (where l.stage = 'converted'))::int, (count(*) filter (where l.stage = 'lost'))::int, (count(*) filter (where l.stage not in ('converted','lost')))::int
  from leads l group by l.source order by count(*) desc;
end $$;

create or replace function analytics_batch_health()
returns table (batch_id uuid, batch_name text, level text, teacher text, enrolled int, capacity int, attendance_pct numeric, homework_pct numeric, exam_avg_pct numeric)
language plpgsql stable security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  return query
  select b.id, b.name, c.level::text, pr.full_name,
    (select count(*)::int from batch_students bs where bs.batch_id = b.id), b.capacity,
    (select round(100.0 * count(*) filter (where a.status in ('present','late')) / nullif(count(*), 0), 1) from attendance a join class_sessions cs on cs.id = a.session_id where cs.batch_id = b.id),
    (select round(100.0 * (select count(*) from submissions s join assignments x on x.id = s.assignment_id where x.batch_id = b.id and s.status <> 'pending')
        / nullif((select count(*) from assignments x where x.batch_id = b.id) * (select count(*) from batch_students bs where bs.batch_id = b.id), 0), 1)),
    (select round(avg(100.0 * qa.score / nullif(z.total_marks, 0)), 1) from quiz_attempts qa join quizzes z on z.id = qa.quiz_id where z.batch_id = b.id and qa.submitted_at is not null)
  from batches b join courses c on c.id = b.course_id left join teachers t on t.id = b.teacher_id left join profiles pr on pr.id = t.profile_id
  where b.status in ('planned','active') order by b.start_date desc;
end $$;

create or replace function analytics_fee_aging()
returns table (bucket text, invoices int, amount numeric) language plpgsql stable security definer set search_path = public as $$
declare today date := (now() at time zone 'Asia/Kolkata')::date;
begin
  if not is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  return query
  with open_inv as (select i.id, i.total_amount, i.amount_paid from student_invoices i where i.status in ('pending','partially_paid','overdue')),
  it as (select ii.invoice_id, ii.due_date, ii.amount, sum(ii.amount) over (partition by ii.invoice_id order by ii.due_date, ii.id) as cum from invoice_items ii join open_inv o on o.id = ii.invoice_id),
  od as (select o.id, o.total_amount - o.amount_paid as outstanding,
           greatest(coalesce((select sum(x.amount) from it x where x.invoice_id = o.id and x.due_date < today), 0) - o.amount_paid, 0) as overdue_amt,
           (select min(x.due_date) from it x where x.invoice_id = o.id and x.cum > o.amount_paid and x.due_date < today) as oldest from open_inv o),
  b as (select case when overdue_amt = 0 then '0 Not yet due' when today - oldest <= 30 then '1 Overdue 1-30 days' when today - oldest <= 60 then '2 Overdue 31-60 days' else '3 Overdue 60+ days' end as bucket,
               case when overdue_amt = 0 then outstanding else overdue_amt end as amt from od)
  select substr(b.bucket, 3), count(*)::int, sum(b.amt) from b group by b.bucket order by b.bucket;
end $$;

-- ---------- privileges: least privilege for the API roles ----------
revoke all on all tables in schema public from anon;
grant select on courses, course_modules, lessons to anon;                                   -- the public website
revoke truncate, references, trigger on all tables in schema public from authenticated;      -- TRUNCATE ignores RLS
revoke all on app_settings, rate_limits from authenticated;

-- columns a logged-in user may change through the API (everything else goes through server code)
revoke update on profiles from authenticated;       grant update (full_name, phone, avatar_url) on profiles to authenticated;      -- not is_active / email / is_sample
revoke update on notifications from authenticated;  grant update (read_at) on notifications to authenticated;
revoke insert, update on submissions from authenticated;
grant insert (assignment_id, student_id, file_path, text_answer, status, submitted_at) on submissions to authenticated;          -- not marks
grant update (file_path, text_answer, status, submitted_at) on submissions to authenticated;
revoke insert on speaking_submissions from authenticated;
grant insert (task_id, student_id, audio_path, attempt_no, status, resubmission_requested, submitted_at) on speaking_submissions to authenticated;

-- functions: nobody gets EXECUTE by default; the RLS helpers need it for logged-in users
revoke execute on all functions in schema public from public, anon;
grant execute on all functions in schema public to authenticated;
revoke execute on function rate_limit_hit(text, int, int), app_setting(text) from authenticated;
grant execute on function verify_certificate(text), public_teachers() to anon;
alter default privileges in schema public revoke execute on functions from public, anon;
