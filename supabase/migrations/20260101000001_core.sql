-- Casa Española: core identity, roles, helpers
create extension if not exists "pgcrypto";
create extension if not exists "pg_trgm";

create type app_role as enum ('admin','teacher','student','parent');
create type course_level as enum ('A1','A2','B1','B2');
create type delivery_mode as enum ('online','offline','hybrid');
create type batch_status as enum ('planned','active','completed','cancelled');
create type attendance_status as enum ('present','absent','late');
create type submission_status as enum ('pending','submitted','late','under_review','graded','returned');
create type invoice_status as enum ('pending','partially_paid','paid','overdue','failed','refunded','cancelled');
create type payment_method as enum ('razorpay','cash','upi','bank_transfer');
create type payment_state as enum ('created','pending_verification','verified','failed','refunded','rejected');
create type lead_stage as enum ('new','contacted','demo_booked','demo_completed','interested','converted','lost');
create type lead_source as enum ('website','whatsapp','instagram','referral','phone','offline');
create type notif_channel as enum ('whatsapp','email','in_app');
create type notif_status as enum ('queued','sent','delivered','read','failed');
create type question_type as enum ('mcq','true_false','fill_blank','match','sentence_order','translation','short_answer','audio');

create or replace function set_updated_at() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;

create table profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null,
  email text,
  phone text,
  avatar_url text,
  is_active boolean not null default true,
  is_sample boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index profiles_email_key on profiles (lower(email)) where email is not null;

create table user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles(id) on delete cascade,
  role app_role not null,
  created_at timestamptz not null default now(),
  unique (user_id, role)
);
create index user_roles_user_idx on user_roles(user_id);

create sequence student_code_seq start 1;
create table students (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null unique references profiles(id) on delete cascade,
  student_code text not null unique default ('CE-' || to_char(now(),'YY') || '-' || lpad(nextval('student_code_seq')::text,5,'0')),
  date_of_birth date,
  address text,
  guardian_name text,
  whatsapp_number text,
  status text not null default 'active' check (status in ('active','inactive','alumni')),
  lead_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table teachers (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null unique references profiles(id) on delete cascade,
  bio text,
  qualifications text,
  public_profile boolean not null default true,
  can_upload_materials boolean not null default true,
  can_grade boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table parents (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null unique references profiles(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table parent_students (
  parent_id uuid not null references parents(id) on delete cascade,
  student_id uuid not null references students(id) on delete cascade,
  relationship text,
  primary key (parent_id, student_id)
);
create index parent_students_student_idx on parent_students(student_id);

create trigger trg_profiles_upd before update on profiles for each row execute function set_updated_at();
create trigger trg_students_upd before update on students for each row execute function set_updated_at();
create trigger trg_teachers_upd before update on teachers for each row execute function set_updated_at();
