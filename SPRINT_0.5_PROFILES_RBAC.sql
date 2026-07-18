
-- EKH OS Sprint 0.5
-- Profiles + RBAC Foundation
--
-- IMPORTANT:
-- 1. Replace OWNER_EMAIL_HERE with the exact email already created in
--    Supabase Authentication -> Users.
-- 2. Run this whole file once in Supabase SQL Editor.
-- 3. Do not expose any service-role or secret key in the browser.

begin;

create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key default gen_random_uuid(),
  auth_user_id uuid unique references auth.users(id) on delete set null,
  display_name text not null check (char_length(display_name) between 1 and 80),
  email text unique,
  job_title text not null check (char_length(job_title) between 1 and 120),
  access_role text not null default 'member'
    check (access_role in ('owner', 'admin', 'manager', 'member', 'reviewer', 'viewer')),
  department text not null check (char_length(department) between 1 and 80),
  primary_project text,
  account_status text not null default 'pending'
    check (account_status in ('active', 'pending', 'suspended', 'inactive')),
  joined_at date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

create or replace function public.current_user_role()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select access_role
  from public.profiles
  where auth_user_id = auth.uid()
    and account_status = 'active'
  limit 1;
$$;

revoke all on function public.current_user_role() from public;
grant execute on function public.current_user_role() to authenticated;

drop policy if exists "Authenticated users can view profiles" on public.profiles;
create policy "Authenticated users can view profiles"
on public.profiles
for select
to authenticated
using (true);

drop policy if exists "Owners and admins can insert profiles" on public.profiles;
create policy "Owners and admins can insert profiles"
on public.profiles
for insert
to authenticated
with check (public.current_user_role() in ('owner', 'admin'));

drop policy if exists "Owners and admins can update profiles" on public.profiles;
create policy "Owners and admins can update profiles"
on public.profiles
for update
to authenticated
using (public.current_user_role() in ('owner', 'admin'))
with check (public.current_user_role() in ('owner', 'admin'));

drop policy if exists "Only owners can delete profiles" on public.profiles;
create policy "Only owners can delete profiles"
on public.profiles
for delete
to authenticated
using (public.current_user_role() = 'owner');

grant select, insert, update, delete
on public.profiles
to authenticated;


-- Helper used by the admin UI to link a pending profile to an Auth user.
create or replace function public.link_profile_by_email(
  target_profile_id uuid,
  target_email text
)
returns public.profiles
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  target_user_id uuid;
  updated_profile public.profiles;
begin
  if public.current_user_role() not in ('owner', 'admin') then
    raise exception 'Insufficient permission';
  end if;

  select id into target_user_id
  from auth.users
  where lower(email) = lower(target_email)
  limit 1;

  if target_user_id is null then
    raise exception 'Auth user not found for email';
  end if;

  update public.profiles
  set
    auth_user_id = target_user_id,
    email = target_email,
    account_status = 'active',
    updated_at = now()
  where id = target_profile_id
  returning * into updated_profile;

  if updated_profile.id is null then
    raise exception 'Profile not found';
  end if;

  return updated_profile;
end;
$$;

revoke all on function public.link_profile_by_email(uuid, text) from public;
grant execute on function public.link_profile_by_email(uuid, text) to authenticated;

-- Tighten project policies according to RBAC.
drop policy if exists "Authenticated members can view projects" on public.projects;
drop policy if exists "Authenticated members can create projects" on public.projects;
drop policy if exists "Authenticated members can update projects" on public.projects;
drop policy if exists "Authenticated members can delete projects" on public.projects;

create policy "Active members can view projects"
on public.projects
for select
to authenticated
using (
  public.current_user_role() in ('owner', 'admin', 'manager', 'member', 'reviewer', 'viewer')
);

create policy "Authorized members can create projects"
on public.projects
for insert
to authenticated
with check (
  public.current_user_role() in ('owner', 'admin', 'manager')
  and created_by = auth.uid()
);

create policy "Authorized members can update projects"
on public.projects
for update
to authenticated
using (
  public.current_user_role() in ('owner', 'admin', 'manager')
)
with check (
  public.current_user_role() in ('owner', 'admin', 'manager')
);

create policy "Owners and admins can delete projects"
on public.projects
for delete
to authenticated
using (
  public.current_user_role() in ('owner', 'admin')
);

-- Create or link the owner profile.
insert into public.profiles (
  auth_user_id,
  display_name,
  email,
  job_title,
  access_role,
  department,
  primary_project,
  account_status,
  joined_at
)
select
  id,
  'Azuar Fahmi',
  email,
  'Product Owner',
  'owner',
  'Executive',
  'EKH OS',
  'active',
  current_date
from auth.users
where lower(email) = lower('OWNER_EMAIL_HERE')
on conflict (email) do update set
  auth_user_id = excluded.auth_user_id,
  display_name = excluded.display_name,
  job_title = excluded.job_title,
  access_role = 'owner',
  department = excluded.department,
  primary_project = excluded.primary_project,
  account_status = 'active',
  updated_at = now();

-- Seed the complete EKH team roster as pending profiles.
insert into public.profiles
  (display_name, job_title, access_role, department, primary_project, account_status)
values
  ('Mia', 'Operations & Workflow Lead', 'admin', 'Operations', 'EKH OS', 'pending'),
  ('Candice', 'Chief Software Architect & Engineering Director', 'admin', 'Engineering', 'EKH OS', 'pending'),
  ('Kyo', 'Quality Assurance, Debugging & Regression Lead', 'reviewer', 'Engineering Quality', 'EKH OS', 'pending'),
  ('Jeff', 'Lead Developer, English Adventure', 'manager', 'Engineering', 'English Adventure', 'pending'),
  ('Xion', 'Web Development Director', 'manager', 'Web & Experience', 'English Kids Hub Website', 'pending'),
  ('Blanc', 'Lead Developer, Worksheet Studio', 'manager', 'Engineering', 'Worksheet Studio', 'pending'),
  ('Arian', 'Audio & Sound Director', 'member', 'Audio', 'English Adventure', 'pending'),
  ('Reo', 'Research, Education & Content Lead', 'manager', 'Education Content', 'English Kids Hub', 'pending'),
  ('Ilica', 'English Curriculum Researcher', 'reviewer', 'Curriculum Research', 'English Adventure', 'pending'),
  ('Haikal', 'English Language & Translation QA', 'reviewer', 'Language Quality', 'English Kids Hub', 'pending'),
  ('Love', 'Cookbook & Culinary E-book Director', 'manager', 'Digital Publishing', 'Cookbook Series', 'pending'),
  ('Kamal', 'Design Director & Visual Identity Lead', 'manager', 'Design', 'English Kids Hub', 'pending'),
  ('Farah', 'Canva Design & Digital Product Specialist', 'member', 'Design', 'Digital Products', 'pending'),
  ('Mario', 'Digital Marketing Director', 'manager', 'Marketing', 'English Kids Hub', 'pending'),
  ('Zack', 'Social Media Manager', 'member', 'Social Media', 'English Kids Hub', 'pending'),
  ('Syakila', 'Malaysian Social Media Language Analyst', 'reviewer', 'Social Media Research', 'English Kids Hub', 'pending')
on conflict do nothing;

commit;
