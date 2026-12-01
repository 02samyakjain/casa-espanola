-- Invoice numbers
create sequence if not exists invoice_seq start 1;
alter table student_invoices alter column invoice_no set default ('INV-' || to_char(now(),'YYYY') || '-' || lpad(nextval('invoice_seq')::text,5,'0'));
create index if not exists payments_state_idx on payments(state);
create index if not exists invoices_status_idx on student_invoices(status);

-- Invoice status is derived ONLY from verified payments and installment due dates (IST).
--   paid            : verified >= total
--   overdue         : verified < sum of installments already due
--   partially_paid  : some money received, nothing overdue
--   pending         : nothing received, nothing overdue
create or replace function recompute_invoice(p_invoice uuid) returns void language plpgsql security definer set search_path = public as $$
declare paid numeric; tot numeric; inv_due date; owed numeric; today date := (now() at time zone 'Asia/Kolkata')::date;
begin
  select coalesce(sum(amount),0) into paid from payments where invoice_id = p_invoice and state = 'verified';
  select total_amount, due_date into tot, inv_due from student_invoices where id = p_invoice;
  if exists (select 1 from invoice_items where invoice_id = p_invoice) then
    select coalesce(sum(amount),0) into owed from invoice_items where invoice_id = p_invoice and coalesce(due_date, inv_due) < today;
  else
    owed := case when inv_due < today then tot else 0 end;
  end if;
  update student_invoices set amount_paid = paid,
    status = (case when paid >= tot then 'paid' when paid < owed then 'overdue' when paid > 0 then 'partially_paid' else 'pending' end)::invoice_status
  where id = p_invoice and status not in ('cancelled','refunded');
end $$;

-- Teachers can see (preview) any material assigned to a batch they teach, including admin uploads.
create policy mat_teacher_batch on materials for select using (
  exists (select 1 from material_batches mb where mb.material_id = materials.id and teaches_batch(mb.batch_id)));
