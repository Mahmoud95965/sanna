-- Sanna — Supabase schema v1 (project "sanna", ref jwudziboeeialakbhfqr)
-- Run once in the Supabase SQL Editor.
-- Auth: Supabase Auth (email + password). auth.users holds credentials;
-- public.profiles holds role/name/faculty/verified. Email confirmation is
-- turned OFF in Auth settings so signup works immediately (no verification
-- flow in the app's design).
-- Rules enforced in the app (mirroring the original localStorage version):
-- cancel only >= 24h before the appointment; a doctor who completed a case
-- type no longer matches it; only verified doctors appear in matching;
-- "treated" increments the doctor's requirement counter for that type.

-- ===== Tables =====
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  role text not null check (role in ('student', 'doctor')),
  name text not null,
  faculty text not null default '',
  phone text,
  verified boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.doctor_profiles (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  requirements jsonb not null default '{"حشو": {"done": 0, "required": 10}, "علاج عصب": {"done": 0, "required": 5}, "خلع": {"done": 0, "required": 5}, "تنظيف": {"done": 0, "required": 8}, "تركيبات": {"done": 0, "required": 4}}'::jsonb,
  rating_avg numeric not null default 0,
  rating_count int not null default 0
);

create table if not exists public.cases (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.profiles (id) on delete cascade,
  student_name text not null,
  type text not null check (type in ('حشو', 'علاج عصب', 'خلع', 'تنظيف', 'تركيبات')),
  tooth text not null default '',
  description text not null default '',
  pain int not null default 1 check (pain between 1 and 5),
  status text not null default 'open' check (status in ('open', 'booked', 'treated', 'cancelled')),
  created_at timestamptz not null default now()
);

create table if not exists public.slots (
  id uuid primary key default gen_random_uuid(),
  doctor_id uuid not null references public.profiles (id) on delete cascade,
  date date not null,
  time text not null,
  clinic text not null,
  status text not null default 'free' check (status in ('free', 'booked')),
  created_at timestamptz not null default now()
);

create table if not exists public.appointments (
  id uuid primary key default gen_random_uuid(),
  doctor_id uuid not null references public.profiles (id) on delete cascade,
  student_id uuid not null references public.profiles (id) on delete cascade,
  case_id uuid not null references public.cases (id) on delete cascade,
  date date not null,
  time text not null,
  clinic text not null,
  status text not null default 'pending' check (status in ('pending', 'confirmed', 'completed', 'cancelled', 'no-show')),
  proposed_by text not null default 'student' check (proposed_by in ('student', 'doctor')),
  created_at timestamptz not null default now()
);

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  appointment_id uuid not null references public.appointments (id) on delete cascade,
  sender_id uuid not null references public.profiles (id) on delete cascade,
  sender_name text not null,
  text text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.ratings (
  id uuid primary key default gen_random_uuid(),
  appointment_id uuid not null references public.appointments (id) on delete cascade,
  doctor_id uuid not null references public.profiles (id) on delete cascade,
  student_id uuid not null references public.profiles (id) on delete cascade,
  stars int not null check (stars between 1 and 5),
  comment text not null default '',
  created_at timestamptz not null default now()
);

-- ===== Indexes =====
create index if not exists idx_cases_status on public.cases (status);
create index if not exists idx_cases_student on public.cases (student_id);
create index if not exists idx_slots_doctor on public.slots (doctor_id);
create index if not exists idx_appts_doctor on public.appointments (doctor_id);
create index if not exists idx_appts_student on public.appointments (student_id);
create index if not exists idx_messages_appt on public.messages (appointment_id);
create index if not exists idx_ratings_doctor on public.ratings (doctor_id);

-- ===== Row Level Security =====
alter table public.profiles enable row level security;
alter table public.doctor_profiles enable row level security;
alter table public.cases enable row level security;
alter table public.slots enable row level security;
alter table public.appointments enable row level security;
alter table public.messages enable row level security;
alter table public.ratings enable row level security;

-- profiles: anyone signed in can read (needed for matching + names);
-- a user inserts/updates only their own row.
drop policy if exists "profiles_read" on public.profiles;
create policy "profiles_read" on public.profiles
  for select to authenticated using (true);
drop policy if exists "profiles_insert_own" on public.profiles;
create policy "profiles_insert_own" on public.profiles
  for insert to authenticated with check (auth.uid() = id);
drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own" on public.profiles
  for update to authenticated using (auth.uid() = id);

-- doctor_profiles: anyone signed in can read; a doctor manages their own
-- row; any signed-in user may update counters (the app updates the treating
-- doctor's requirement counter + rating when a case is completed/rated).
drop policy if exists "doctor_profiles_read" on public.doctor_profiles;
create policy "doctor_profiles_read" on public.doctor_profiles
  for select to authenticated using (true);
drop policy if exists "doctor_profiles_insert_own" on public.doctor_profiles;
create policy "doctor_profiles_insert_own" on public.doctor_profiles
  for insert to authenticated with check (auth.uid() = user_id);
drop policy if exists "doctor_profiles_update" on public.doctor_profiles;
create policy "doctor_profiles_update" on public.doctor_profiles
  for update to authenticated using (true);

-- cases: anyone signed in can read open cases (matching); a student inserts
-- only their own; the owning student or any doctor may update (booking /
-- status changes).
drop policy if exists "cases_read" on public.cases;
create policy "cases_read" on public.cases
  for select to authenticated using (true);
drop policy if exists "cases_insert_own" on public.cases;
create policy "cases_insert_own" on public.cases
  for insert to authenticated with check (auth.uid() = student_id);
drop policy if exists "cases_update" on public.cases;
create policy "cases_update" on public.cases
  for update to authenticated using (
    auth.uid() = student_id
    or exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'doctor')
  );

-- slots: anyone signed in can read; a doctor inserts/updates/deletes only
-- their own slots.
drop policy if exists "slots_read" on public.slots;
create policy "slots_read" on public.slots
  for select to authenticated using (true);
drop policy if exists "slots_insert_own" on public.slots;
create policy "slots_insert_own" on public.slots
  for insert to authenticated with check (auth.uid() = doctor_id);
drop policy if exists "slots_update_own" on public.slots;
create policy "slots_update_own" on public.slots
  for update to authenticated using (auth.uid() = doctor_id);
drop policy if exists "slots_delete_own" on public.slots;
create policy "slots_delete_own" on public.slots
  for delete to authenticated using (auth.uid() = doctor_id);

-- appointments: only the involved doctor or student can read/insert/update.
drop policy if exists "appts_read_party" on public.appointments;
create policy "appts_read_party" on public.appointments
  for select to authenticated using (auth.uid() = doctor_id or auth.uid() = student_id);
drop policy if exists "appts_insert_party" on public.appointments;
create policy "appts_insert_party" on public.appointments
  for insert to authenticated with check (auth.uid() = doctor_id or auth.uid() = student_id);
drop policy if exists "appts_update_party" on public.appointments;
create policy "appts_update_party" on public.appointments
  for update to authenticated using (auth.uid() = doctor_id or auth.uid() = student_id);

-- messages: only a party of the appointment can read or send.
drop policy if exists "messages_read_party" on public.messages;
create policy "messages_read_party" on public.messages
  for select to authenticated using (
    exists (select 1 from public.appointments a
            where a.id = appointment_id
            and (a.doctor_id = auth.uid() or a.student_id = auth.uid()))
  );
drop policy if exists "messages_insert_party" on public.messages;
create policy "messages_insert_party" on public.messages
  for insert to authenticated with check (
    auth.uid() = sender_id
    and exists (select 1 from public.appointments a
                where a.id = appointment_id
                and (a.doctor_id = auth.uid() or a.student_id = auth.uid()))
  );

-- ratings: anyone signed in can read; only the rating student inserts.
drop policy if exists "ratings_read" on public.ratings;
create policy "ratings_read" on public.ratings
  for select to authenticated using (true);
drop policy if exists "ratings_insert_own" on public.ratings;
create policy "ratings_insert_own" on public.ratings
  for insert to authenticated with check (auth.uid() = student_id);
