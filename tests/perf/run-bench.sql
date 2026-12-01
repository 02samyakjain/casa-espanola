\set QUIET on
\i tests/perf/bench.sql
select 'x' \gset
select id::text as su from profiles where email='s7@perf.test' \gset
select id::text as pu from profiles where email='p7@perf.test' \gset
select id::text as tu from profiles where email='t3@perf.test' \gset
select id::text as au from profiles where email='a1@perf.test' \gset
\echo === STUDENT (RLS) ===
set role authenticated;
select bench('attendance summary (view)', :'su', 'select * from student_attendance_summary');
select bench('attendance history, 60 newest + class info', :'su', 'select a.status, cs.starts_at from attendance a join class_sessions cs on cs.id=a.session_id order by a.marked_at desc limit 60');
select bench('homework list', :'su', 'select * from assignments order by due_at desc');
select bench('my submissions', :'su', 'select * from submissions');
select bench('invoices + installments', :'su', 'select i.*, (select count(*) from invoice_items x where x.invoice_id=i.id) from student_invoices i');
select bench('payments', :'su', 'select * from payments');
select bench('unread notification count', :'su', $$select id from notifications where channel='in_app' and read_at is null$$);
select bench('notification list (50)', :'su', $$select * from notifications where channel='in_app' order by created_at desc limit 50$$);
select bench('upcoming classes (5)', :'su', 'select * from class_sessions where starts_at > now() order by starts_at limit 5');
select bench('quizzes', :'su', 'select * from quizzes');
\echo === PARENT (RLS) ===
select bench('children', :'pu', 'select * from students');
select bench('attendance summary (view)', :'pu', 'select * from student_attendance_summary');
select bench('recent submissions (40)', :'pu', 'select * from submissions order by submitted_at desc limit 40');
select bench('released exam results (60)', :'pu', 'select * from quiz_attempts order by submitted_at desc limit 60');
\echo === TEACHER (RLS) ===
select bench('my batches', :'tu', 'select * from batches');
select bench('students I can see', :'tu', 'select * from students');
select bench('assignments in my batches', :'tu', 'select * from assignments');
\echo === ADMIN analytics (user session) ===
set role authenticated;
select bench('analytics_monthly(12)', :'au', 'select * from analytics_monthly(12)');
select bench('analytics_lead_sources', :'au', 'select * from analytics_lead_sources()');
select bench('analytics_batch_health', :'au', 'select * from analytics_batch_health()');
select bench('analytics_fee_aging', :'au', 'select * from analytics_fee_aging()');
reset role;
\echo === ADMIN pages (service role, no RLS) ===
select bench('students list page 1 + name search', '', $$select s.id, p.full_name from students s join profiles p on p.id=s.profile_id where p.full_name ilike '%student 1%' order by s.created_at desc limit 25$$);
select bench('leads: stage filter, page 1', '', $$select * from leads where stage='interested' order by created_at desc limit 25$$);
select bench('leads: phone search', '', $$select * from leads where phone_normalized like '%8000000%' limit 25$$);
select bench('fees page: all invoice totals', '', 'select total_amount, amount_paid, status from student_invoices');
select bench('batch page: roster with names', '', $$select bs.student_id, p.full_name from batch_students bs join students s on s.id=bs.student_id join profiles p on p.id=s.profile_id where bs.batch_id=(select id from batches limit 1)$$);
select bench('attendance report for one month (all batches)', '', $$select a.status, s.student_code from attendance a join class_sessions cs on cs.id=a.session_id join students s on s.id=a.student_id where cs.starts_at >= now()-interval '30 days'$$);
select bench('admin stats: pending homework reviews', '', $$select id from submissions where status in ('submitted','late','under_review')$$);
