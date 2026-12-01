-- Courses, batches, sessions, attendance, materials, homework, quizzes, speaking
create table courses (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  level course_level not null,
  description text,
  syllabus text,
  duration_weeks int not null check (duration_weeks > 0),
  fee_amount numeric(10,2) not null check (fee_amount >= 0),
  is_published boolean not null default true,
  is_sample boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table course_modules (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references courses(id) on delete cascade,
  title text not null, position int not null default 0,
  unique (course_id, position)
);
create table lessons (
  id uuid primary key default gen_random_uuid(),
  module_id uuid not null references course_modules(id) on delete cascade,
  title text not null, summary text, position int not null default 0,
  unique (module_id, position)
);
create table batches (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  course_id uuid not null references courses(id),
  teacher_id uuid references teachers(id),
  mode delivery_mode not null default 'online',
  capacity int not null default 20 check (capacity > 0),
  start_date date not null,
  end_date date,
  timetable jsonb not null default '[]',  -- [{day:"Mon",start:"18:00",end:"19:00"}]
  status batch_status not null default 'planned',
  is_sample boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (end_date is null or end_date >= start_date)
);
create index batches_course_idx on batches(course_id);
create index batches_teacher_idx on batches(teacher_id);
create table batch_students (
  batch_id uuid not null references batches(id) on delete cascade,
  student_id uuid not null references students(id) on delete cascade,
  enrolled_at timestamptz not null default now(),
  completed_at timestamptz,
  primary key (batch_id, student_id)
);
create index batch_students_student_idx on batch_students(student_id);

create table class_sessions (
  id uuid primary key default gen_random_uuid(),
  batch_id uuid not null references batches(id) on delete cascade,
  lesson_id uuid references lessons(id),
  teacher_id uuid references teachers(id),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  mode delivery_mode not null default 'online',
  meeting_url text,
  location text,
  notes text,
  check (ends_at > starts_at)
);
create index class_sessions_batch_time_idx on class_sessions(batch_id, starts_at);
create table attendance (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references class_sessions(id) on delete cascade,
  student_id uuid not null references students(id) on delete cascade,
  status attendance_status not null,
  marked_by uuid references profiles(id),
  marked_at timestamptz not null default now(),
  unique (session_id, student_id)
);
create index attendance_student_idx on attendance(student_id);

create table materials (
  id uuid primary key default gen_random_uuid(),
  lesson_id uuid references lessons(id) on delete set null,
  title text not null, description text,
  file_type text not null check (file_type in ('pdf','docx','pptx','image','audio','video')),
  storage_path text not null,           -- private bucket 'materials'
  is_published boolean not null default false,
  allow_download boolean not null default true,
  uploaded_by uuid references profiles(id),
  created_at timestamptz not null default now()
);
create table material_batches (
  material_id uuid not null references materials(id) on delete cascade,
  batch_id uuid not null references batches(id) on delete cascade,
  primary key (material_id, batch_id)
);

create table assignments (
  id uuid primary key default gen_random_uuid(),
  batch_id uuid not null references batches(id) on delete cascade,
  created_by uuid references teachers(id),
  title text not null, instructions text,
  reference_path text,
  max_marks numeric(6,2) not null default 10 check (max_marks > 0),
  due_at timestamptz not null,
  created_at timestamptz not null default now()
);
create index assignments_batch_idx on assignments(batch_id);
create table submissions (
  id uuid primary key default gen_random_uuid(),
  assignment_id uuid not null references assignments(id) on delete cascade,
  student_id uuid not null references students(id) on delete cascade,
  file_path text, text_answer text,
  status submission_status not null default 'submitted',
  marks numeric(6,2),
  submitted_at timestamptz not null default now(),
  unique (assignment_id, student_id)
);
create index submissions_student_idx on submissions(student_id);
create table submission_feedback (
  id uuid primary key default gen_random_uuid(),
  submission_id uuid not null references submissions(id) on delete cascade,
  teacher_id uuid references teachers(id),
  comments text not null,
  created_at timestamptz not null default now()
);

create table quizzes (
  id uuid primary key default gen_random_uuid(),
  batch_id uuid references batches(id) on delete cascade,
  title text not null,
  duration_minutes int not null check (duration_minutes > 0),
  total_marks numeric(6,2) not null default 0,
  randomize boolean not null default true,
  opens_at timestamptz, closes_at timestamptz,
  results_release_at timestamptz,         -- answers hidden until this moment
  created_by uuid references teachers(id),
  created_at timestamptz not null default now()
);
create table questions (
  id uuid primary key default gen_random_uuid(),
  quiz_id uuid not null references quizzes(id) on delete cascade,
  type question_type not null,
  prompt text not null,
  options jsonb,                          -- choices / match pairs (no answers here)
  audio_path text,
  marks numeric(5,2) not null default 1,
  position int not null default 0
);
-- Answer keys are isolated so student-facing SELECT on questions can never leak them.
create table question_answer_keys (
  question_id uuid primary key references questions(id) on delete cascade,
  correct_answer jsonb not null,
  explanation text
);
create table quiz_attempts (
  id uuid primary key default gen_random_uuid(),
  quiz_id uuid not null references quizzes(id) on delete cascade,
  student_id uuid not null references students(id) on delete cascade,
  started_at timestamptz not null default now(),
  submitted_at timestamptz,
  score numeric(6,2),
  needs_manual_review boolean not null default false,
  unique (quiz_id, student_id)
);
create table quiz_answers (
  id uuid primary key default gen_random_uuid(),
  attempt_id uuid not null references quiz_attempts(id) on delete cascade,
  question_id uuid not null references questions(id) on delete cascade,
  answer jsonb, is_correct boolean, marks_awarded numeric(5,2),
  unique (attempt_id, question_id)
);

create table speaking_tasks (
  id uuid primary key default gen_random_uuid(),
  batch_id uuid not null references batches(id) on delete cascade,
  created_by uuid references teachers(id),
  title text not null, instructions text, due_at timestamptz,
  created_at timestamptz not null default now()
);
create table speaking_submissions (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references speaking_tasks(id) on delete cascade,
  student_id uuid not null references students(id) on delete cascade,
  audio_path text not null,              -- private bucket 'speaking'
  attempt_no int not null default 1,
  resubmission_requested boolean not null default false,
  submitted_at timestamptz not null default now(),
  unique (task_id, student_id, attempt_no)
);
create table speaking_feedback (
  id uuid primary key default gen_random_uuid(),
  submission_id uuid not null references speaking_submissions(id) on delete cascade,
  teacher_id uuid references teachers(id),
  pronunciation int check (pronunciation between 0 and 10),
  fluency int check (fluency between 0 and 10),
  vocabulary int check (vocabulary between 0 and 10),
  grammar int check (grammar between 0 and 10),
  comments text,
  created_at timestamptz not null default now()
);

create trigger trg_courses_upd before update on courses for each row execute function set_updated_at();
create trigger trg_batches_upd before update on batches for each row execute function set_updated_at();
