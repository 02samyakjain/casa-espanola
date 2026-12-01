-- ===== Leads: de-duplicate on the last 10 digits (so +91 98765 43210 == 098765-43210 == 9876543210) =====
drop index if exists leads_open_phone_key;
alter table leads drop column phone_normalized;
alter table leads add column phone_normalized text generated always as (right(regexp_replace(phone, '\D', '', 'g'), 10)) stored;
create unique index leads_open_phone_key on leads(phone_normalized) where stage not in ('converted','lost');
alter table leads add column whatsapp_consent_at timestamptz;        -- explicit opt-in captured on the enquiry form / by inbound message
create index leads_assignee_idx on leads(assigned_to, follow_up_on);
alter table demo_bookings add column meeting_url text;
alter table demo_bookings add column confirmed_at timestamptz;
create index demo_status_idx on demo_bookings(status, preferred_at);

-- ===== Notifications become a real outbox: users OR leads, dedupe keys, send timestamps =====
alter table notifications alter column user_id drop not null;
alter table notifications add column lead_id uuid references leads(id) on delete cascade;
alter table notifications add column to_phone text;
alter table notifications add column to_email text;
alter table notifications add column dedupe_key text;
alter table notifications add column sent_at timestamptz;
alter table notifications add constraint notifications_recipient_chk check (user_id is not null or lead_id is not null);
alter table notifications add constraint notifications_dedupe_key unique (dedupe_key);   -- NULLs are distinct, so only keyed rows are protected
create index notifications_provider_idx on notifications(provider_message_id) where provider_message_id is not null;

-- ===== Announcements: also visible to parents of students in a targeted batch =====
drop policy ann_read on announcements;
create policy ann_read on announcements for select using (auth.uid() is not null and exists (
  select 1 from announcement_targets t where t.announcement_id = announcements.id and (
    (t.role is not null and has_role(t.role))
    or (t.batch_id is not null and (teaches_batch(t.batch_id)
        or exists (select 1 from batch_students bs where bs.batch_id = t.batch_id and can_view_student(bs.student_id)))))));
