-- Fees, payments, notifications, CRM, certificates, audit
create table student_invoices (
  id uuid primary key default gen_random_uuid(),
  invoice_no text not null unique,
  student_id uuid not null references students(id),
  batch_id uuid references batches(id),
  total_amount numeric(10,2) not null check (total_amount >= 0),
  amount_paid numeric(10,2) not null default 0 check (amount_paid >= 0),
  due_date date not null,
  status invoice_status not null default 'pending',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index invoices_student_idx on student_invoices(student_id);
create index invoices_due_idx on student_invoices(status, due_date);
create table invoice_items (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid not null references student_invoices(id) on delete cascade,
  description text not null,
  amount numeric(10,2) not null check (amount >= 0),
  due_date date                          -- installment due date
);
create table payments (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid not null references student_invoices(id),
  student_id uuid not null references students(id),
  method payment_method not null,
  amount numeric(10,2) not null check (amount > 0),
  state payment_state not null default 'created',
  reference text,
  paid_on date,
  notes text,
  recorded_by uuid references profiles(id),
  verified_by uuid references profiles(id),
  verified_at timestamptz,
  created_at timestamptz not null default now(),
  check (method = 'razorpay' or recorded_by is not null)
);
create index payments_invoice_idx on payments(invoice_id);
create table payment_transactions (       -- gateway-level records (server writes only)
  id uuid primary key default gen_random_uuid(),
  payment_id uuid not null references payments(id) on delete cascade,
  razorpay_order_id text not null unique,
  razorpay_payment_id text unique,
  razorpay_signature text,
  refund_id text unique,
  refund_amount numeric(10,2),
  raw jsonb,
  created_at timestamptz not null default now()
);
create table webhook_events (              -- idempotency for webhooks
  event_id text primary key,
  provider text not null,
  payload jsonb not null,
  processed_at timestamptz not null default now()
);
create sequence receipt_seq start 1;
create table payment_receipts (
  id uuid primary key default gen_random_uuid(),
  payment_id uuid not null unique references payments(id),
  receipt_no text not null unique default ('RCT-' || to_char(now(),'YYYY') || '-' || lpad(nextval('receipt_seq')::text,6,'0')),
  issued_at timestamptz not null default now()
);
create table fee_reminders (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid not null references student_invoices(id) on delete cascade,
  remind_on date not null,
  sent_at timestamptz,
  unique (invoice_id, remind_on)
);

create table announcements (
  id uuid primary key default gen_random_uuid(),
  title text not null, body text not null,
  created_by uuid references profiles(id),
  published_at timestamptz not null default now()
);
create table announcement_targets (
  id uuid primary key default gen_random_uuid(),
  announcement_id uuid not null references announcements(id) on delete cascade,
  batch_id uuid references batches(id) on delete cascade,
  role app_role,
  check (batch_id is not null or role is not null)
);
create table notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles(id) on delete cascade,
  channel notif_channel not null,
  template text not null,
  payload jsonb not null default '{}',
  status notif_status not null default 'queued',
  provider_message_id text,
  attempts int not null default 0,
  last_error text,
  next_attempt_at timestamptz default now(),
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index notifications_queue_idx on notifications(status, next_attempt_at);
create index notifications_user_idx on notifications(user_id, created_at desc);
create table notification_preferences (
  user_id uuid primary key references profiles(id) on delete cascade,
  whatsapp_enabled boolean not null default false,
  whatsapp_consent_at timestamptz,        -- explicit opt-in timestamp
  email_enabled boolean not null default true,
  in_app_enabled boolean not null default true
);

create table leads (
  id uuid primary key default gen_random_uuid(),
  name text not null, phone text not null, email text,
  interested_course course_level,
  preferred_mode delivery_mode,
  source lead_source not null default 'website',
  stage lead_stage not null default 'new',
  assigned_to uuid references profiles(id),
  follow_up_on date,
  notes text,
  converted_student_id uuid references students(id),
  phone_normalized text generated always as (regexp_replace(phone,'\D','','g')) stored,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
-- duplicate protection: one open lead per phone
create unique index leads_open_phone_key on leads(phone_normalized) where stage not in ('converted','lost');
create index leads_stage_idx on leads(stage, follow_up_on);
create index leads_name_trgm on leads using gin (name gin_trgm_ops);
create table lead_activities (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid not null references leads(id) on delete cascade,
  actor_id uuid references profiles(id),
  kind text not null, detail text,
  created_at timestamptz not null default now()
);
create table demo_bookings (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid references leads(id) on delete set null,
  name text not null, phone text not null, email text,
  course course_level, mode delivery_mode,
  preferred_at timestamptz not null,
  status text not null default 'requested' check (status in ('requested','confirmed','completed','cancelled','no_show')),
  created_at timestamptz not null default now()
);

create sequence certificate_seq start 1;
create table certificates (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references students(id),
  batch_id uuid not null references batches(id),
  level course_level not null,
  certificate_no text not null unique default ('CE-CERT-' || to_char(now(),'YYYY') || '-' || lpad(nextval('certificate_seq')::text,5,'0')),
  completion_date date not null,
  approved_by uuid references profiles(id),
  approved_at timestamptz,
  pdf_path text,
  unique (student_id, batch_id)
);
create table audit_logs (
  id bigint generated always as identity primary key,
  actor_id uuid, action text not null, entity text not null, entity_id text,
  detail jsonb, ip inet,
  created_at timestamptz not null default now()
);
create index audit_entity_idx on audit_logs(entity, created_at desc);

create trigger trg_invoices_upd before update on student_invoices for each row execute function set_updated_at();
create trigger trg_leads_upd before update on leads for each row execute function set_updated_at();

-- Single place that recomputes invoice state from VERIFIED payments only.
create or replace function recompute_invoice(p_invoice uuid) returns void language plpgsql security definer set search_path = public as $$
declare paid numeric; tot numeric; due date;
begin
  select coalesce(sum(amount),0) into paid from payments where invoice_id = p_invoice and state = 'verified';
  select total_amount, due_date into tot, due from student_invoices where id = p_invoice;
  update student_invoices set amount_paid = paid,
    status = (case when paid >= tot then 'paid'
                  when paid > 0 then 'partially_paid'
                  when due < current_date then 'overdue' else 'pending' end)::invoice_status
  where id = p_invoice and status not in ('cancelled','refunded');
end $$;
create or replace function trg_payment_recompute() returns trigger language plpgsql as $$
begin perform recompute_invoice(coalesce(new.invoice_id, old.invoice_id)); return null; end $$;
create trigger payments_recompute after insert or update or delete on payments for each row execute function trg_payment_recompute();
