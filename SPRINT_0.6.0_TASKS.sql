
begin;

create table if not exists public.tasks (
  id uuid primary key default gen_random_uuid(),
  project_id uuid references public.projects(id) on delete set null,
  title text not null,
  description text,
  expected_outcome text,
  assignee_profile_id uuid references public.profiles(id) on delete set null,
  reviewer_profile_id uuid references public.profiles(id) on delete set null,
  status text not null default 'todo',
  priority text not null default 'medium',
  due_date date,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.tasks drop constraint if exists tasks_status_check;
alter table public.tasks add constraint tasks_status_check
check (status in ('todo','in_progress','review','completed','blocked','cancelled'));

alter table public.tasks drop constraint if exists tasks_priority_check;
alter table public.tasks add constraint tasks_priority_check
check (priority in ('critical','high','medium','low'));

create index if not exists tasks_project_id_idx on public.tasks(project_id);
create index if not exists tasks_assignee_profile_id_idx on public.tasks(assignee_profile_id);
create index if not exists tasks_reviewer_profile_id_idx on public.tasks(reviewer_profile_id);
create index if not exists tasks_status_idx on public.tasks(status);
create index if not exists tasks_due_date_idx on public.tasks(due_date);

alter table public.tasks enable row level security;

drop policy if exists "tasks_select_authenticated" on public.tasks;
create policy "tasks_select_authenticated"
on public.tasks for select to authenticated using (true);

drop policy if exists "tasks_insert_owner_admin_manager" on public.tasks;
create policy "tasks_insert_owner_admin_manager"
on public.tasks for insert to authenticated
with check (
  exists (
    select 1 from public.profiles p
    where p.auth_user_id = auth.uid()
      and p.access_role in ('owner','admin','manager')
      and p.account_status = 'active'
  )
);

drop policy if exists "tasks_update_authorised" on public.tasks;
create policy "tasks_update_authorised"
on public.tasks for update to authenticated
using (
  exists (
    select 1 from public.profiles p
    where p.auth_user_id = auth.uid()
      and p.account_status = 'active'
      and (
        p.access_role in ('owner','admin','manager')
        or p.id = tasks.assignee_profile_id
        or p.id = tasks.reviewer_profile_id
      )
  )
)
with check (
  exists (
    select 1 from public.profiles p
    where p.auth_user_id = auth.uid()
      and p.account_status = 'active'
      and (
        p.access_role in ('owner','admin','manager')
        or p.id = tasks.assignee_profile_id
        or p.id = tasks.reviewer_profile_id
      )
  )
);

drop policy if exists "tasks_delete_owner_admin" on public.tasks;
create policy "tasks_delete_owner_admin"
on public.tasks for delete to authenticated
using (
  exists (
    select 1 from public.profiles p
    where p.auth_user_id = auth.uid()
      and p.access_role in ('owner','admin')
      and p.account_status = 'active'
  )
);

commit;
