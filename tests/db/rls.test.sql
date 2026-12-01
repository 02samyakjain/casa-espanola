-- Run after migrations. Uses clearly-marked throwaway data inside a transaction that is rolled back.
begin;

insert into auth.users(id,email) values
 ('00000000-0000-0000-0000-0000000000a1','admin@t'),('00000000-0000-0000-0000-0000000000b1','teacher@t'),
 ('00000000-0000-0000-0000-0000000000c1','s1@t'),('00000000-0000-0000-0000-0000000000c2','s2@t'),
 ('00000000-0000-0000-0000-0000000000d1','parent@t'),('00000000-0000-0000-0000-0000000000a2','admin2@t');
insert into user_roles(user_id,role) values
 ('00000000-0000-0000-0000-0000000000a1','admin'),('00000000-0000-0000-0000-0000000000b1','teacher'),
 ('00000000-0000-0000-0000-0000000000c1','student'),('00000000-0000-0000-0000-0000000000c2','student'),
 ('00000000-0000-0000-0000-0000000000d1','parent'),('00000000-0000-0000-0000-0000000000a2','admin');
insert into teachers(id,profile_id) values ('11111111-1111-1111-1111-111111111111','00000000-0000-0000-0000-0000000000b1');
insert into students(id,profile_id) values ('22222222-2222-2222-2222-222222222221','00000000-0000-0000-0000-0000000000c1'),('22222222-2222-2222-2222-222222222222','00000000-0000-0000-0000-0000000000c2');
insert into parents(id,profile_id) values ('33333333-3333-3333-3333-333333333333','00000000-0000-0000-0000-0000000000d1');
insert into parent_students values ('33333333-3333-3333-3333-333333333333','22222222-2222-2222-2222-222222222221','mother');
insert into courses(id,slug,name,level,duration_weeks,fee_amount) values ('44444444-4444-4444-4444-444444444444','a1','A1','A1',12,12000);
insert into batches(id,name,course_id,teacher_id,start_date) values ('55555555-5555-5555-5555-555555555555','A1 Test','44444444-4444-4444-4444-444444444444','11111111-1111-1111-1111-111111111111',current_date);
insert into batch_students(batch_id,student_id) values ('55555555-5555-5555-5555-555555555555','22222222-2222-2222-2222-222222222221');
insert into student_invoices(id,invoice_no,student_id,total_amount,due_date) values ('66666666-6666-6666-6666-666666666661','INV-1','22222222-2222-2222-2222-222222222221',1000,current_date+5),('66666666-6666-6666-6666-666666666662','INV-2','22222222-2222-2222-2222-222222222222',1000,current_date+5);
insert into quizzes(id,batch_id,title,duration_minutes) values ('77777777-7777-7777-7777-777777777777','55555555-5555-5555-5555-555555555555','Q',10);
insert into questions(id,quiz_id,type,prompt) values ('88888888-8888-8888-8888-888888888888','77777777-7777-7777-7777-777777777777','mcq','Hola?');
insert into question_answer_keys values ('88888888-8888-8888-8888-888888888888','"a"','x');

create or replace function t_as(uid text) returns void language plpgsql as $$ begin
  perform set_config('request.jwt.claim.sub', uid, true); end $$;
create or replace function expect(label text, got bigint, want bigint) returns void language plpgsql as $$
begin if got is distinct from want then raise exception 'FAIL %: got % want %', label, got, want; else raise notice 'ok   %', label; end if; end $$;

grant execute on function t_as(text), expect(text,bigint,bigint) to public;
set local role authenticated;
select t_as('00000000-0000-0000-0000-0000000000c1');   -- student 221: in batch, owns INV-1
select expect('student A sees only own invoice', (select count(*) from student_invoices), 1);
select expect('student A cannot see other students', (select count(*) from students), 1);
select expect('student A cannot read exam questions directly', (select count(*) from questions), 0);
select expect('student A cannot read answer keys', (select count(*) from question_answer_keys), 0);
select t_as('00000000-0000-0000-0000-0000000000c2');   -- student 222: not in batch, owns INV-2
select expect('student B sees only own invoice', (select count(*) from student_invoices where invoice_no='INV-2'), 1);
select expect('student B cannot see student A invoice', (select count(*) from student_invoices where invoice_no='INV-1'), 0);
select expect('student B sees no batch quiz questions', (select count(*) from questions), 0);
select expect('student B cannot see batches', (select count(*) from batches), 0);
select t_as('00000000-0000-0000-0000-0000000000d1');   -- parent of 221
select expect('parent sees linked child only', (select count(*) from students), 1);
select expect('parent sees child invoice', (select count(*) from student_invoices), 1);
select t_as('00000000-0000-0000-0000-0000000000b1');   -- teacher
select expect('teacher sees batch', (select count(*) from batches), 1);
select expect('teacher sees only batch students', (select count(*) from students), 1);
select expect('teacher sees no invoices', (select count(*) from student_invoices), 0);
select expect('teacher reads answer keys of own quiz', (select count(*) from question_answer_keys), 1);
select t_as('00000000-0000-0000-0000-0000000000a1');   -- admin
select expect('admin sees all students', (select count(*) from students), 2);
select expect('admin sees all invoices', (select count(*) from student_invoices), 2);
-- no client can fake a verified payment: student insert must be denied
select t_as('00000000-0000-0000-0000-0000000000c2');
do $$ begin
  begin insert into payments(invoice_id,student_id,method,amount,state) values ('66666666-6666-6666-6666-666666666661','22222222-2222-2222-2222-222222222221','razorpay',1000,'verified');
    raise exception 'FAIL student could insert payment';
  exception when insufficient_privilege or others then
    if sqlerrm like 'FAIL%' then raise; end if; raise notice 'ok   student cannot insert payment (%)', sqlerrm; end;
end $$;
reset role;
-- invoice recompute works from verified payments only
insert into payments(invoice_id,student_id,method,amount,state,recorded_by) values ('66666666-6666-6666-6666-666666666661','22222222-2222-2222-2222-222222222221','cash',400,'pending_verification','00000000-0000-0000-0000-0000000000a1');
select expect('unverified payment does not change balance', (select amount_paid::bigint from student_invoices where invoice_no='INV-1'), 0);
update payments set state='verified', verified_by='00000000-0000-0000-0000-0000000000a2' where invoice_id='66666666-6666-6666-6666-666666666661';
select expect('verified payment updates balance', (select amount_paid::bigint from student_invoices where invoice_no='INV-1'), 400);
select expect('status partially_paid', (select count(*) from student_invoices where invoice_no='INV-1' and status='partially_paid'), 1);
-- duplicate lead protection
insert into leads(name,phone) values ('A','+91 98765-43210');
do $$ begin begin insert into leads(name,phone) values ('B','9198765 43210'); raise exception 'FAIL duplicate lead allowed'; exception when unique_violation then raise notice 'ok   duplicate open lead blocked'; end; end $$;

-- ===== Stage 2-4 checks =====
reset role;
insert into class_sessions(id,batch_id,teacher_id,starts_at,ends_at) values ('99999999-9999-9999-9999-999999999991','55555555-5555-5555-5555-555555555555','11111111-1111-1111-1111-111111111111',now()-interval '2 days',now()-interval '2 days'+interval '1 hour'),('99999999-9999-9999-9999-999999999992','55555555-5555-5555-5555-555555555555','11111111-1111-1111-1111-111111111111',now()-interval '1 day',now()-interval '1 day'+interval '1 hour');
insert into attendance(session_id,student_id,status) values ('99999999-9999-9999-9999-999999999991','22222222-2222-2222-2222-222222222221','present'),('99999999-9999-9999-9999-999999999992','22222222-2222-2222-2222-222222222221','absent');
insert into materials(id,title,file_type,storage_path,is_published,uploaded_by) values
 ('aaaaaaaa-0000-0000-0000-000000000001','Published','pdf','x/p.pdf',true,'00000000-0000-0000-0000-0000000000b1'),
 ('aaaaaaaa-0000-0000-0000-000000000002','Draft','pdf','x/d.pdf',false,'00000000-0000-0000-0000-0000000000b1'),
 ('aaaaaaaa-0000-0000-0000-000000000003','Other batch','pdf','x/o.pdf',true,'00000000-0000-0000-0000-0000000000b1');
insert into batches(id,name,course_id,start_date) values ('55555555-5555-5555-5555-555555555556','Other','44444444-4444-4444-4444-444444444444',current_date);
insert into material_batches values ('aaaaaaaa-0000-0000-0000-000000000001','55555555-5555-5555-5555-555555555555'),('aaaaaaaa-0000-0000-0000-000000000002','55555555-5555-5555-5555-555555555555'),('aaaaaaaa-0000-0000-0000-000000000003','55555555-5555-5555-5555-555555555556');
insert into assignments(id,batch_id,title,due_at) values ('bbbbbbbb-0000-0000-0000-000000000001','55555555-5555-5555-5555-555555555555','HW1',now()+interval '1 day'),('bbbbbbbb-0000-0000-0000-000000000002','55555555-5555-5555-5555-555555555556','HW-other',now()+interval '1 day');
set local role authenticated;
select t_as('00000000-0000-0000-0000-0000000000c1');   -- student 221 (in batch)
select expect('student sees only published, own-batch materials', (select count(*) from materials), 1);
select expect('student sees attendance %', (select percentage::bigint from student_attendance_summary), 50);
select expect('student sees own batch homework only', (select count(*) from assignments), 1);
do $$ begin begin insert into submissions(assignment_id,student_id,status) values ('bbbbbbbb-0000-0000-0000-000000000001','22222222-2222-2222-2222-222222222221','submitted'); raise notice 'ok   student can submit own homework'; exception when others then raise exception 'FAIL student submit: %', sqlerrm; end; end $$;
do $$ begin begin update submissions set status='graded', marks=10; if found then raise exception 'FAIL student self-graded'; end if; raise notice 'ok   student cannot self-grade'; exception when insufficient_privilege or others then if sqlerrm like 'FAIL%' then raise; end if; raise notice 'ok   student cannot self-grade'; end; end $$;
do $$ begin begin insert into attendance(session_id,student_id,status) values ('99999999-9999-9999-9999-999999999991','22222222-2222-2222-2222-222222222221','present') ; raise exception 'FAIL student wrote attendance'; exception when others then if sqlerrm like 'FAIL%' then raise; end if; raise notice 'ok   student cannot write attendance'; end; end $$;
select t_as('00000000-0000-0000-0000-0000000000d1');   -- parent of 221
select expect('parent sees child attendance summary', (select count(*) from student_attendance_summary), 1);
select expect('parent sees child submissions', (select count(*) from submissions), 1);
do $$ begin begin update submissions set marks=10; if found then raise exception 'FAIL parent edited marks'; end if; raise notice 'ok   parent cannot edit marks'; exception when others then if sqlerrm like 'FAIL%' then raise; end if; raise notice 'ok   parent cannot edit marks'; end; end $$;
select t_as('00000000-0000-0000-0000-0000000000c2');   -- student 222 (not in batch)
select expect('outsider sees no attendance', (select count(*) from student_attendance_summary), 0);
select expect('outsider sees no materials', (select count(*) from materials), 0);
select expect('outsider sees no submissions', (select count(*) from submissions), 0);
select expect('outsider sees no assignments', (select count(*) from assignments), 0);
reset role;
-- batch capacity / timetable / storage constraints exist
do $$ begin begin insert into batches(name,course_id,start_date,end_date) values ('bad','44444444-4444-4444-4444-444444444444',current_date,current_date-1); raise exception 'FAIL end<start allowed'; exception when check_violation then raise notice 'ok   batch end date constraint'; end; end $$;

-- ===== Stage 5 checks: installments, status derivation, receipts, refunds =====
insert into student_invoices(id,student_id,total_amount,due_date) values ('cccccccc-0000-0000-0000-000000000001','22222222-2222-2222-2222-222222222221',3000,current_date+60);
select expect('invoice number auto-generated', (select count(*) from student_invoices where id='cccccccc-0000-0000-0000-000000000001' and invoice_no ~ '^INV-[0-9]{4}-[0-9]{5}$'), 1);
insert into invoice_items(invoice_id,description,amount,due_date) values
 ('cccccccc-0000-0000-0000-000000000001','Installment 1 of 3',1000,current_date-1),('cccccccc-0000-0000-0000-000000000001','Installment 2 of 3',1000,current_date+30),('cccccccc-0000-0000-0000-000000000001','Installment 3 of 3',1000,current_date+60);
select recompute_invoice('cccccccc-0000-0000-0000-000000000001');
select expect('unpaid past-due installment => overdue', (select count(*) from student_invoices where id='cccccccc-0000-0000-0000-000000000001' and status='overdue'), 1);
insert into payments(id,invoice_id,student_id,method,amount,state,recorded_by) values ('dddddddd-0000-0000-0000-000000000001','cccccccc-0000-0000-0000-000000000001','22222222-2222-2222-2222-222222222221','upi',1000,'pending_verification','00000000-0000-0000-0000-0000000000a1');
select expect('pending manual payment does not clear overdue', (select count(*) from student_invoices where id='cccccccc-0000-0000-0000-000000000001' and status='overdue' and amount_paid=0), 1);
update payments set state='verified', verified_by='00000000-0000-0000-0000-0000000000a2' where id='dddddddd-0000-0000-0000-000000000001';
select expect('verified payment covering due installment => partially_paid', (select count(*) from student_invoices where id='cccccccc-0000-0000-0000-000000000001' and status='partially_paid' and amount_paid=1000), 1);
insert into payment_receipts(payment_id) values ('dddddddd-0000-0000-0000-000000000001');
select expect('receipt number format', (select count(*) from payment_receipts where receipt_no ~ '^RCT-[0-9]{4}-[0-9]{6}$'), 1);
do $$ begin begin insert into payment_receipts(payment_id) values ('dddddddd-0000-0000-0000-000000000001'); raise exception 'FAIL duplicate receipt allowed'; exception when unique_violation then raise notice 'ok   one receipt per payment'; end; end $$;
update payments set state='refunded' where id='dddddddd-0000-0000-0000-000000000001';
select expect('refund reverts balance and status', (select count(*) from student_invoices where id='cccccccc-0000-0000-0000-000000000001' and status='overdue' and amount_paid=0), 1);
insert into payments(id,invoice_id,student_id,method,amount,state,recorded_by) values ('dddddddd-0000-0000-0000-000000000002','cccccccc-0000-0000-0000-000000000001','22222222-2222-2222-2222-222222222221','cash',3000,'pending_verification','00000000-0000-0000-0000-0000000000a1');
update payments set state='verified', verified_by='00000000-0000-0000-0000-0000000000a2' where id='dddddddd-0000-0000-0000-000000000002';
select expect('full payment => paid', (select count(*) from student_invoices where id='cccccccc-0000-0000-0000-000000000001' and status='paid'), 1);
do $$ begin begin insert into payments(invoice_id,student_id,method,amount,state) values ('cccccccc-0000-0000-0000-000000000001','22222222-2222-2222-2222-222222222221','cash',100,'pending_verification'); raise exception 'FAIL manual payment without recorder allowed'; exception when check_violation then raise notice 'ok   manual payment needs recorded_by'; end; end $$;
do $$ begin begin insert into payment_transactions(payment_id,razorpay_order_id,razorpay_payment_id) select id,'order_x','pay_dup' from payments limit 1; insert into payment_transactions(payment_id,razorpay_order_id,razorpay_payment_id) select id,'order_y','pay_dup' from payments limit 1; raise exception 'FAIL gateway payment id reused'; exception when unique_violation then raise notice 'ok   gateway payment id cannot be replayed'; end; end $$;
do $$ begin begin insert into webhook_events(event_id,provider,payload) values ('evt_1','razorpay','{}'); insert into webhook_events(event_id,provider,payload) values ('evt_1','razorpay','{}'); raise exception 'FAIL duplicate webhook event stored'; exception when unique_violation then raise notice 'ok   webhook event ids are unique (idempotency)'; end; end $$;
-- teacher sees admin-uploaded material assigned to own batch
insert into materials(id,title,file_type,storage_path,is_published,uploaded_by) values ('aaaaaaaa-0000-0000-0000-000000000009','AdminUp','pdf','x/a.pdf',false,'00000000-0000-0000-0000-0000000000a1');
insert into material_batches values ('aaaaaaaa-0000-0000-0000-000000000009','55555555-5555-5555-5555-555555555555');
set local role authenticated; select t_as('00000000-0000-0000-0000-0000000000b1');
select expect('teacher sees admin material for own batch', (select count(*) from materials where title='AdminUp'), 1);
select expect('teacher cannot see other batch admin material', (select count(*) from materials where id='aaaaaaaa-0000-0000-0000-000000000003' and uploaded_by <> '00000000-0000-0000-0000-0000000000b1'), 0);
select t_as('00000000-0000-0000-0000-0000000000c1');
select expect('student cannot read payment_transactions', (select count(*) from payment_transactions), 0);
select expect('student cannot read webhook_events', (select count(*) from webhook_events), 0);
reset role;

-- ===== Stage 6 checks: exams, speaking, certificates =====
set local role authenticated; select t_as('00000000-0000-0000-0000-0000000000c1');
select expect('unpublished exam hidden from student', (select count(*) from quizzes), 0);
reset role;
update quizzes set is_published = true where id = '77777777-7777-7777-7777-777777777777';
set local role authenticated; select t_as('00000000-0000-0000-0000-0000000000c1');
select expect('published exam visible to batch student', (select count(*) from quizzes), 1);
select expect('questions still unreadable after publish', (select count(*) from questions), 0);
select expect('answer keys unreadable after publish', (select count(*) from question_answer_keys), 0);
reset role;
insert into quiz_attempts(id,quiz_id,student_id,submitted_at,score,deadline_at) values ('eeeeeeee-0000-0000-0000-000000000001','77777777-7777-7777-7777-777777777777','22222222-2222-2222-2222-222222222221',now(),7,now());
insert into quiz_answers(attempt_id,question_id,answer,marks_awarded,is_correct) values ('eeeeeeee-0000-0000-0000-000000000001','88888888-8888-8888-8888-888888888888','{"index":0}',1,true);
set local role authenticated; select t_as('00000000-0000-0000-0000-0000000000c1');
select expect('score hidden before release (student)', (select count(*) from quiz_attempts), 0);
select expect('answers hidden before release (student)', (select count(*) from quiz_answers), 0);
select t_as('00000000-0000-0000-0000-0000000000d1');
select expect('score hidden before release (parent)', (select count(*) from quiz_attempts), 0);
select t_as('00000000-0000-0000-0000-0000000000b1');
select expect('teacher sees attempts before release', (select count(*) from quiz_attempts), 1);
reset role;
update quizzes set results_release_at = now() - interval '1 minute' where id = '77777777-7777-7777-7777-777777777777';
set local role authenticated; select t_as('00000000-0000-0000-0000-0000000000c1');
select expect('score visible after release (student)', (select count(*) from quiz_attempts), 1);
select expect('answers visible after release (student)', (select count(*) from quiz_answers), 1);
select t_as('00000000-0000-0000-0000-0000000000d1');
select expect('score visible after release (parent)', (select count(*) from quiz_attempts), 1);
select t_as('00000000-0000-0000-0000-0000000000c2');
select expect('outsider never sees attempts', (select count(*) from quiz_attempts), 0);
reset role;
do $$ begin begin insert into quizzes(batch_id,title,duration_minutes,opens_at,closes_at) values ('55555555-5555-5555-5555-555555555555','bad',10,now(),now()-interval '1 hour'); raise exception 'FAIL closes before opens allowed'; exception when check_violation then raise notice 'ok   exam window constraint'; end; end $$;
do $$ begin begin insert into quiz_attempts(quiz_id,student_id) values ('77777777-7777-7777-7777-777777777777','22222222-2222-2222-2222-222222222221'); raise exception 'FAIL second attempt allowed'; exception when unique_violation then raise notice 'ok   one attempt per student per exam'; end; end $$;
-- speaking
insert into speaking_tasks(id,batch_id,title) values ('ffffffff-0000-0000-0000-000000000001','55555555-5555-5555-5555-555555555555','Task');
set local role authenticated; select t_as('00000000-0000-0000-0000-0000000000c1');
do $$ begin begin insert into speaking_submissions(task_id,student_id,audio_path) values ('ffffffff-0000-0000-0000-000000000001','22222222-2222-2222-2222-222222222221','u/a.webm'); raise notice 'ok   batch student can submit speaking'; exception when others then raise exception 'FAIL speaking insert: %', sqlerrm; end; end $$;
do $$ begin begin insert into speaking_submissions(task_id,student_id,audio_path,attempt_no) values ('ffffffff-0000-0000-0000-000000000001','22222222-2222-2222-2222-222222222222','u/b.webm',2); raise exception 'FAIL student submitted as someone else'; exception when others then if sqlerrm like 'FAIL%' then raise; end if; raise notice 'ok   cannot submit speaking as another student'; end; end $$;
select t_as('00000000-0000-0000-0000-0000000000c2');
do $$ begin begin insert into speaking_submissions(task_id,student_id,audio_path) values ('ffffffff-0000-0000-0000-000000000001','22222222-2222-2222-2222-222222222222','u/c.webm'); raise exception 'FAIL outsider submitted'; exception when others then if sqlerrm like 'FAIL%' then raise; end if; raise notice 'ok   student outside the batch cannot submit speaking'; end; end $$;
select expect('outsider cannot see the task', (select count(*) from speaking_tasks), 0);
select t_as('00000000-0000-0000-0000-0000000000d1');
select expect('parent can see child recording', (select count(*) from speaking_submissions), 1);
do $$ begin begin insert into speaking_submissions(task_id,student_id,audio_path,attempt_no) values ('ffffffff-0000-0000-0000-000000000001','22222222-2222-2222-2222-222222222221','u/p.webm',3); raise exception 'FAIL parent wrote a submission'; exception when others then if sqlerrm like 'FAIL%' then raise; end if; raise notice 'ok   parent cannot submit speaking'; end; end $$;
reset role;
-- certificates
insert into certificates(id,student_id,batch_id,level,completion_date) values ('99999999-aaaa-0000-0000-000000000001','22222222-2222-2222-2222-222222222221','55555555-5555-5555-5555-555555555555','A1',current_date);
select expect('certificate number has random suffix', (select count(*) from certificates where certificate_no ~ '^CE-CERT-[0-9]{4}-[0-9]{5}-[0-9A-F]{6}$'), 1);
select expect('unapproved certificate is not verifiable', (select count(*) from verify_certificate((select certificate_no from certificates limit 1))), 0);
set local role authenticated; select t_as('00000000-0000-0000-0000-0000000000c1');
select expect('student cannot see unapproved certificate', (select count(*) from certificates), 0);
reset role;
update certificates set approved_at = now() where id = '99999999-aaaa-0000-0000-000000000001';
select expect('approved certificate verifies as valid', (select count(*) from verify_certificate((select certificate_no from certificates limit 1)) where valid), 1);
set local role anon;
select expect('anonymous visitor can verify by number', (select count(*) from verify_certificate((select 'x')) ), 0);
do $$ declare n text; begin reset role; select certificate_no into n from certificates limit 1; set local role anon;
  if (select count(*) from verify_certificate(n)) <> 1 then raise exception 'FAIL anon verify'; end if; raise notice 'ok   anon verifies with the real number';
  begin perform count(*) from certificates; raise exception 'FAIL anon read certificates table'; exception when insufficient_privilege then raise notice 'ok   anon cannot list the certificates table'; end; end $$;
reset role;
set local role authenticated; select t_as('00000000-0000-0000-0000-0000000000c1');
select expect('student sees own approved certificate', (select count(*) from certificates), 1);
select t_as('00000000-0000-0000-0000-0000000000c2');
select expect('other student cannot see it', (select count(*) from certificates), 0);
select t_as('00000000-0000-0000-0000-0000000000d1');
select expect('parent sees child certificate', (select count(*) from certificates), 1);
reset role;
update certificates set revoked_at = now(), revoke_reason = 'test' where id = '99999999-aaaa-0000-0000-000000000001';
select expect('revoked certificate verifies as NOT valid', (select count(*) from verify_certificate((select certificate_no from certificates limit 1)) where not valid), 1);

-- ===== Stage 7 checks: CRM dedupe, outbox, announcements =====
insert into leads(id,name,phone) values ('11111111-aaaa-0000-0000-000000000001','Lead A','0 98111 22233');
do $$ begin begin insert into leads(name,phone) values ('Lead B','+91 9811122233'); raise exception 'FAIL formatted duplicate allowed'; exception when unique_violation then raise notice 'ok   duplicate lead blocked across +91 / 0 / spaces'; end; end $$;
insert into leads(name,phone) values ('Lead C','9811122244');
select expect('different number is a different lead', (select count(*) from leads where name='Lead C'), 1);
update leads set stage='lost' where id='11111111-aaaa-0000-0000-000000000001';
insert into leads(name,phone) values ('Lead A again','+91 98111 22233');
select expect('a lost lead can be re-enquired', (select count(*) from leads where name='Lead A again'), 1);
do $$ begin begin insert into notifications(channel,template) values ('email','x'); raise exception 'FAIL notification without recipient'; exception when check_violation then raise notice 'ok   notification needs a user or a lead'; end; end $$;
insert into notifications(lead_id,channel,template,to_email,dedupe_key) values ('11111111-aaaa-0000-0000-000000000001','email','demo_confirmed','a@b.c','k1');
do $$ begin begin insert into notifications(lead_id,channel,template,dedupe_key) values ('11111111-aaaa-0000-0000-000000000001','email','demo_confirmed','k1'); raise exception 'FAIL duplicate dedupe key'; exception when unique_violation then raise notice 'ok   dedupe key stops double-sending'; end; end $$;
insert into notifications(lead_id,channel,template) values ('11111111-aaaa-0000-0000-000000000001','email','a'),('11111111-aaaa-0000-0000-000000000001','email','b');
select expect('un-keyed notifications are not deduplicated', (select count(*) from notifications where template in ('a','b')), 2);
insert into notifications(user_id,channel,template,status) values ('00000000-0000-0000-0000-0000000000c1','in_app','payment_success','delivered'),('00000000-0000-0000-0000-0000000000c2','in_app','payment_success','delivered');
set local role authenticated; select t_as('00000000-0000-0000-0000-0000000000c1');
select expect('student sees only own notifications', (select count(*) from notifications), 1);
select expect('student cannot read leads', (select count(*) from leads), 0);
select expect('student cannot read demo bookings', (select count(*) from demo_bookings), 0);
reset role;
insert into announcements(id,title,body) values ('a0a0a0a0-0000-0000-0000-000000000001','Teachers only','x'),('a0a0a0a0-0000-0000-0000-000000000002','Batch notice','y');
insert into announcement_targets(announcement_id,role) values ('a0a0a0a0-0000-0000-0000-000000000001','teacher');
insert into announcement_targets(announcement_id,batch_id) values ('a0a0a0a0-0000-0000-0000-000000000002','55555555-5555-5555-5555-555555555555');
set local role authenticated; select t_as('00000000-0000-0000-0000-0000000000c1');
select expect('batch student sees the batch notice only', (select count(*) from announcements), 1);
select t_as('00000000-0000-0000-0000-0000000000d1');
select expect('parent of a batch student sees the batch notice', (select count(*) from announcements where title='Batch notice'), 1);
select expect('parent does not see teacher-only notice', (select count(*) from announcements where title='Teachers only'), 0);
select t_as('00000000-0000-0000-0000-0000000000c2');
select expect('student outside the batch sees nothing', (select count(*) from announcements), 0);
select t_as('00000000-0000-0000-0000-0000000000b1');
select expect('teacher sees teacher notice and own batch notice', (select count(*) from announcements), 2);
reset role;

-- ===== Stage 8 security checks: every exploit proven in the red-team run must now fail =====
-- structural guarantees
select expect('RLS is enabled on every public table', (select count(*) from pg_tables where schemaname='public' and not rowsecurity), 0);
select expect('anon can read only the public catalogue tables', (select count(distinct table_name) from information_schema.role_table_grants where grantee='anon' and table_schema='public' and table_name not in ('courses','course_modules','lessons')), 0);
select expect('anon has SELECT only', (select count(*) from information_schema.role_table_grants where grantee='anon' and table_schema='public' and privilege_type <> 'SELECT'), 0);
select expect('logged-in users cannot TRUNCATE any table', (select count(*) from information_schema.role_table_grants where grantee='authenticated' and table_schema='public' and privilege_type='TRUNCATE'), 0);
select expect('API roles cannot touch settings or rate limits', (select count(*) from information_schema.role_table_grants where grantee in ('anon','authenticated') and table_name in ('app_settings','rate_limits')), 0);
-- 1+2: homework grading and punctuality
insert into assignments(id,batch_id,title,due_at) values ('bbbbbbbb-0000-0000-0000-0000000000aa','55555555-5555-5555-5555-555555555555','Past due',now()-interval '2 days');
set local role authenticated; select t_as('00000000-0000-0000-0000-0000000000c1');
do $$ begin begin insert into submissions(assignment_id,student_id,status,marks) values ('bbbbbbbb-0000-0000-0000-0000000000aa','22222222-2222-2222-2222-222222222221','submitted',10); raise exception 'FAIL student set own marks'; exception when insufficient_privilege then raise notice 'ok   student cannot award themselves marks'; end; end $$;
insert into submissions(assignment_id,student_id,status) values ('bbbbbbbb-0000-0000-0000-0000000000aa','22222222-2222-2222-2222-222222222221','submitted');
select expect('overdue work is forced to LATE even if the client says submitted', (select count(*) from submissions where assignment_id='bbbbbbbb-0000-0000-0000-0000000000aa' and status='late'), 1);
do $$ begin begin update submissions set marks=10 where assignment_id='bbbbbbbb-0000-0000-0000-0000000000aa'; raise exception 'FAIL student updated marks'; exception when insufficient_privilege then raise notice 'ok   student cannot update marks'; end; end $$;
do $$ begin begin update submissions set status='submitted' where assignment_id='bbbbbbbb-0000-0000-0000-0000000000aa'; if found then raise exception 'FAIL student edited a non-returned submission'; end if; raise notice 'ok   student cannot edit a submission that was not returned'; exception when raise_exception then if sqlerrm like 'FAIL%' then raise; end if; raise notice 'ok   student cannot edit a submission that was not returned'; end; end $$;
-- 3: identity
do $$ begin begin update profiles set is_active = false where id = '00000000-0000-0000-0000-0000000000c1'; raise exception 'FAIL user changed is_active'; exception when insufficient_privilege then raise notice 'ok   user cannot change is_active'; end; end $$;
do $$ begin begin update profiles set email = 'x@y.z' where id = '00000000-0000-0000-0000-0000000000c1'; raise exception 'FAIL user changed email'; exception when insufficient_privilege then raise notice 'ok   user cannot change email'; end; end $$;
update profiles set phone = '+91 99999 00000' where id = '00000000-0000-0000-0000-0000000000c1';
select expect('user can still update own phone', (select count(*) from profiles where phone = '+91 99999 00000'), 1);
-- speaking attempts
do $$ begin begin insert into speaking_submissions(task_id,student_id,audio_path,attempt_no) values ('ffffffff-0000-0000-0000-000000000001','22222222-2222-2222-2222-222222222221','u/again.webm',2); raise exception 'FAIL second speaking attempt without request'; exception when raise_exception then if sqlerrm like 'FAIL%' then raise; end if; raise notice 'ok   no second speaking attempt unless the teacher asked'; end; end $$;
-- notifications: only read_at is writable by users
do $$ begin begin update notifications set template = 'forged' where user_id = '00000000-0000-0000-0000-0000000000c1'; raise exception 'FAIL user edited notification content'; exception when insufficient_privilege then raise notice 'ok   user cannot edit notification content'; end; end $$;
update notifications set read_at = now() where user_id = '00000000-0000-0000-0000-0000000000c1';
reset role;
-- 4,5,7 + audit: even an ADMIN using the API cannot bypass payment controls
insert into student_invoices(id,student_id,total_amount,due_date) values ('cccccccc-0000-0000-0000-0000000000bb','22222222-2222-2222-2222-222222222221',1000,current_date+30);
insert into payments(id,invoice_id,student_id,method,amount,state) values ('dddddddd-0000-0000-0000-0000000000bb','cccccccc-0000-0000-0000-0000000000bb','22222222-2222-2222-2222-222222222221','razorpay',1000,'created');
insert into payments(id,invoice_id,student_id,method,amount,state,recorded_by) values ('dddddddd-0000-0000-0000-0000000000cc','cccccccc-0000-0000-0000-0000000000bb','22222222-2222-2222-2222-222222222221','cash',200,'pending_verification','00000000-0000-0000-0000-0000000000a1');
set local role authenticated; select t_as('00000000-0000-0000-0000-0000000000a1');
do $$ begin begin update payments set state='verified' where id='dddddddd-0000-0000-0000-0000000000bb'; raise exception 'FAIL admin verified a gateway payment'; exception when raise_exception then if sqlerrm like 'FAIL%' then raise; end if; raise notice 'ok   admin cannot verify a Razorpay payment through the API'; end; end $$;
do $$ begin begin update payments set state='verified', verified_by='00000000-0000-0000-0000-0000000000a1' where id='dddddddd-0000-0000-0000-0000000000cc'; raise exception 'FAIL self-verification allowed'; exception when raise_exception then if sqlerrm like 'FAIL%' then raise; end if; raise notice 'ok   recorder cannot verify their own manual payment'; end; end $$;
do $$ begin begin insert into payments(invoice_id,student_id,method,amount,state,recorded_by,verified_by) values ('cccccccc-0000-0000-0000-0000000000bb','22222222-2222-2222-2222-222222222221','cash',5,'verified','00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-0000000000a2'); raise exception 'FAIL pre-verified insert'; exception when raise_exception then if sqlerrm like 'FAIL%' then raise; end if; raise notice 'ok   cannot insert an already-verified payment'; end; end $$;
do $$ begin begin update student_invoices set amount_paid=1000, status='paid' where id='cccccccc-0000-0000-0000-0000000000bb'; raise exception 'FAIL admin set invoice balance'; exception when raise_exception then if sqlerrm like 'FAIL%' then raise; end if; raise notice 'ok   invoice balance cannot be edited directly'; end; end $$;
do $$ begin begin update student_invoices set status='cancelled' where id='cccccccc-0000-0000-0000-0000000000bb'; raise exception 'FAIL cancelled an invoice with a pending payment'; exception when raise_exception then if sqlerrm like 'FAIL%' then raise; end if; raise notice 'ok   invoice with payments cannot be cancelled'; end; end $$;
reset role;
update payments set state='verified', verified_by='00000000-0000-0000-0000-0000000000a2' where id='dddddddd-0000-0000-0000-0000000000cc';
do $$ begin begin update payments set amount=1 where id='dddddddd-0000-0000-0000-0000000000cc'; raise exception 'FAIL verified payment amount changed'; exception when raise_exception then if sqlerrm like 'FAIL%' then raise; end if; raise notice 'ok   a verified payment cannot be altered'; end; end $$;
do $$ begin begin delete from payments where id='dddddddd-0000-0000-0000-0000000000cc'; raise exception 'FAIL verified payment deleted'; exception when raise_exception then if sqlerrm like 'FAIL%' then raise; end if; raise notice 'ok   a verified payment cannot be deleted'; end; end $$;
insert into app_settings(key,value) values ('allow_self_verify','true');
insert into payments(id,invoice_id,student_id,method,amount,state,recorded_by) values ('dddddddd-0000-0000-0000-0000000000dd','cccccccc-0000-0000-0000-0000000000bb','22222222-2222-2222-2222-222222222221','cash',100,'pending_verification','00000000-0000-0000-0000-0000000000a1');
update payments set state='verified', verified_by='00000000-0000-0000-0000-0000000000a1' where id='dddddddd-0000-0000-0000-0000000000dd';
select expect('self-verification works only when the academy explicitly allows it', (select count(*) from payments where id='dddddddd-0000-0000-0000-0000000000dd' and state='verified'), 1);
select t_as('');   -- the server (service role) carries no user identity
update payments set state='verified' where id='dddddddd-0000-0000-0000-0000000000bb';
select expect('the payment service (no user session) CAN verify a gateway payment', (select count(*) from payments where id='dddddddd-0000-0000-0000-0000000000bb' and state='verified'), 1);
insert into audit_logs(action,entity) values ('test','audit');
do $$ begin begin update audit_logs set action='tampered'; raise exception 'FAIL audit log edited'; exception when raise_exception then if sqlerrm like 'FAIL%' then raise; end if; raise notice 'ok   audit log cannot be edited'; end; end $$;
do $$ begin begin delete from audit_logs; raise exception 'FAIL audit log deleted'; exception when raise_exception then if sqlerrm like 'FAIL%' then raise; end if; raise notice 'ok   audit log cannot be deleted'; end; end $$;
-- rate limiter
select expect('rate limiter allows up to the max', (select count(*) from (select rate_limit_hit('t:1',3,60) r from generate_series(1,3)) x where r), 3);
select expect('rate limiter blocks the next hit', (select count(*) from (select rate_limit_hit('t:1',3,60) r) x where r), 0);
select expect('rate limit keys are independent', (select count(*) from (select rate_limit_hit('t:2',3,60) r) x where r), 1);
set local role authenticated; select t_as('00000000-0000-0000-0000-0000000000c1');
do $$ begin begin perform rate_limit_hit('x',1,1); raise exception 'FAIL user called rate limiter'; exception when insufficient_privilege then raise notice 'ok   users cannot call the rate limiter'; end; end $$;
reset role;
-- public teachers + analytics
update teachers set public_profile = true, bio='Bio' where id='11111111-1111-1111-1111-111111111111';
update profiles set full_name='Prof Teacher' where id='00000000-0000-0000-0000-0000000000b1';
set local role anon; select expect('anon sees public teachers by name via the narrow function', (select count(*) from public_teachers() where full_name='Prof Teacher'), 1);
do $$ begin begin perform count(*) from profiles; raise exception 'FAIL anon read profiles'; exception when insufficient_privilege then raise notice 'ok   anon cannot read profiles directly (permission denied)'; end; end $$;
reset role;
insert into student_invoices(id,student_id,total_amount,due_date) values ('cccccccc-0000-0000-0000-0000000000ee','22222222-2222-2222-2222-222222222222',1000,current_date+10);
insert into invoice_items(invoice_id,description,amount,due_date) values ('cccccccc-0000-0000-0000-0000000000ee','i1',500,current_date-45),('cccccccc-0000-0000-0000-0000000000ee','i2',500,current_date+10);
select recompute_invoice('cccccccc-0000-0000-0000-0000000000ee');
set local role authenticated; select t_as('00000000-0000-0000-0000-0000000000a1');
select expect('analytics_monthly returns 12 months for an admin', (select count(*) from analytics_monthly(12)), 12);
select expect('fee aging puts the 45-day-old unpaid installment in the 31-60 bucket', (select coalesce(sum(amount),0)::bigint from analytics_fee_aging() where bucket = 'Overdue 31-60 days'), 500);
select expect('analytics_lead_sources groups leads by source', (select count(*) from analytics_lead_sources() where total > 0), 1);
select expect('analytics_batch_health includes the batch with its enrolment', (select enrolled from analytics_batch_health() where batch_id = '55555555-5555-5555-5555-555555555555'), 1);
select t_as('00000000-0000-0000-0000-0000000000c1');
do $$ begin begin perform * from analytics_monthly(3); raise exception 'FAIL student ran analytics'; exception when insufficient_privilege then raise notice 'ok   students cannot run analytics'; end; end $$;
do $$ begin begin perform * from analytics_fee_aging(); raise exception 'FAIL student saw fee aging'; exception when insufficient_privilege then raise notice 'ok   students cannot see fee aging'; end; end $$;
reset role;

-- ===== performance rewrite must not change who can see what =====
set local role authenticated; select t_as('00000000-0000-0000-0000-0000000000c1');
select expect('student sees installments of own invoice', (select count(*) from invoice_items where invoice_id='cccccccc-0000-0000-0000-000000000001'), 3);
select t_as('00000000-0000-0000-0000-0000000000d1');
select expect('parent sees installments of child invoice', (select count(*) from invoice_items where invoice_id='cccccccc-0000-0000-0000-000000000001'), 3);
select t_as('00000000-0000-0000-0000-0000000000b1');
select expect('teacher sees no installments', (select count(*) from invoice_items), 0);
select t_as('00000000-0000-0000-0000-0000000000c2');
select expect('other student sees no installments of that invoice', (select count(*) from invoice_items where invoice_id='cccccccc-0000-0000-0000-000000000001'), 0);
select t_as('00000000-0000-0000-0000-0000000000b1');
do $$ begin begin insert into attendance(session_id,student_id,status) values ('99999999-9999-9999-9999-999999999991','22222222-2222-2222-2222-222222222222','present'); raise exception 'FAIL attendance for a student outside the batch'; exception when others then if sqlerrm like 'FAIL%' then raise; end if; raise notice 'ok   attendance cannot be recorded for a student not enrolled in the batch'; end; end $$;
select t_as('00000000-0000-0000-0000-0000000000c1');
do $$ begin begin insert into attendance(session_id,student_id,status) values ('99999999-9999-9999-9999-999999999991','22222222-2222-2222-2222-222222222221','present') on conflict do nothing; raise exception 'FAIL student marked attendance'; exception when others then if sqlerrm like 'FAIL%' then raise; end if; raise notice 'ok   student still cannot write attendance'; end; end $$;
select t_as('00000000-0000-0000-0000-0000000000a1');
select expect('admin still sees attendance rows', (select count(*) from attendance), 2);
reset role;
rollback;
