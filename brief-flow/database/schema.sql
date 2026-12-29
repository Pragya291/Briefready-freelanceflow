-- BriefFlow backend foundation, created for Team Trillect Round 2.
-- FRESH SUPABASE DATABASE ONLY. This does not alter or replace an existing FreelanceFlow schema.
-- Then apply backend/migrations/0008_briefready_import.sql for the private reviewed-brief import.
begin;
do $$ begin
  if to_regclass('public.clients') is not null
     or to_regclass('public.projects') is not null
     or to_regclass('public.tasks') is not null
     or to_regclass('public.user_roles') is not null then
    raise exception 'Existing workspace tables detected. Do not apply fresh schema over existing data.';
  end if;
end $$;

create schema if not exists briefflow_private;
revoke all on schema briefflow_private from public,anon;
grant usage on schema briefflow_private to authenticated;

create type public.app_role as enum ('freelancer','client');
create type public.project_status as enum ('ACTIVE','COMPLETED','ON_HOLD');
create type public.task_status as enum ('TODO','IN_PROGRESS','COMPLETED');
create type public.task_priority as enum ('LOW','MEDIUM','HIGH');

-- Identity and role provisioning are owned by the auth/database administrators.
-- Users cannot change their roles by editing auth metadata or their profile.
create table public.user_roles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role public.app_role not null default 'freelancer',
  created_at timestamptz not null default now()
);
alter table public.user_roles enable row level security;
revoke all on public.user_roles from public,anon,authenticated;
grant select on public.user_roles to authenticated;
grant all on public.user_roles to service_role;
create policy "read own role" on public.user_roles for select to authenticated
  using(user_id=(select auth.uid()));

create function public.my_role() returns public.app_role
language sql stable security invoker set search_path='' as $$
  select role from public.user_roles where user_id=(select auth.uid());
$$;
revoke execute on function public.my_role() from public,anon;
grant execute on function public.my_role() to authenticated;

-- Fresh signups initially receive freelancer. A trusted admin provisions client roles.
-- No user_metadata is consumed; no privileged public function is exposed.
create function briefflow_private.assign_default_role() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  insert into public.user_roles(user_id,role) values(new.id,'freelancer') on conflict (user_id) do nothing;
  return new;
end $$;
revoke execute on function briefflow_private.assign_default_role() from public,anon,authenticated;
create trigger briefflow_assign_default_role after insert on auth.users
for each row execute function briefflow_private.assign_default_role();
insert into public.user_roles(user_id,role)
select id,'freelancer'::public.app_role from auth.users on conflict(user_id) do nothing;

create table public.clients (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 150),
  company text check(company is null or char_length(company)<=150),
  email text check(email is null or char_length(email)<=254),
  phone text check(phone is null or char_length(phone)<=60),
  address text check(address is null or char_length(address)<=8000),
  default_hourly_rate numeric(12,2) not null default 0 check(default_hourly_rate>=0),
  notes text check(notes is null or char_length(notes)<=8000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index clients_owner_idx on public.clients(user_id,created_at desc);
alter table public.clients enable row level security;
revoke all on public.clients from public,anon,authenticated;
grant select,insert,update,delete on public.clients to authenticated;
grant all on public.clients to service_role;
create policy "freelancer owns client records" on public.clients for all to authenticated
 using(user_id=(select auth.uid()) and (select public.my_role())='freelancer')
 with check(user_id=(select auth.uid()) and (select public.my_role())='freelancer');

create table public.projects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  client_id uuid not null references public.clients(id) on delete cascade,
  name text not null check(char_length(trim(name)) between 1 and 150),
  description text check(description is null or char_length(description)<=8000),
  status public.project_status not null default 'ON_HOLD',
  budget numeric(12,2) not null check(budget>=0),
  hourly_rate numeric(12,2) check(hourly_rate is null or hourly_rate>=0),
  start_date date,
  deadline date,
  shared_with_client boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint project_date_order check(start_date is null or deadline is null or deadline>=start_date)
);
create index projects_owner_idx on public.projects(user_id,created_at desc);
create index projects_client_idx on public.projects(client_id);
alter table public.projects enable row level security;
revoke all on public.projects from public,anon,authenticated;
grant select,insert,update,delete on public.projects to authenticated;
grant all on public.projects to service_role;
create policy "freelancer owns project records" on public.projects for all to authenticated
 using(user_id=(select auth.uid()) and (select public.my_role())='freelancer')
 with check(user_id=(select auth.uid()) and (select public.my_role())='freelancer'
   and exists(select 1 from public.clients c where c.id=projects.client_id and c.user_id=(select auth.uid())));

create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  project_id uuid not null references public.projects(id) on delete cascade,
  title text not null check(char_length(trim(title)) between 1 and 500),
  description text check(description is null or char_length(description)<=8000),
  status public.task_status not null default 'TODO',
  priority public.task_priority not null default 'MEDIUM',
  due_date date,
  client_visible boolean not null default false,
  phase text check(phase is null or char_length(phase)<=150),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index tasks_owner_idx on public.tasks(user_id,created_at desc);
create index tasks_project_idx on public.tasks(project_id);
alter table public.tasks enable row level security;
revoke all on public.tasks from public,anon,authenticated;
grant select,insert,update,delete on public.tasks to authenticated;
grant all on public.tasks to service_role;
create policy "freelancer owns task records" on public.tasks for all to authenticated
 using(user_id=(select auth.uid()) and (select public.my_role())='freelancer')
 with check(user_id=(select auth.uid()) and (select public.my_role())='freelancer'
   and exists(select 1 from public.projects p where p.id=tasks.project_id and p.user_id=(select auth.uid())));

create function briefflow_private.touch_updated_at() returns trigger
language plpgsql security invoker set search_path='' as $$
begin new.updated_at=now();return new;end $$;
revoke execute on function briefflow_private.touch_updated_at() from public,anon,authenticated;
create trigger clients_touch before update on public.clients for each row execute function briefflow_private.touch_updated_at();
create trigger projects_touch before update on public.projects for each row execute function briefflow_private.touch_updated_at();
create trigger tasks_touch before update on public.tasks for each row execute function briefflow_private.touch_updated_at();

-- Explicit admin-provisioned client-account links. No automatic matching on unverified email.
create table public.client_links (
  client_id uuid primary key references public.clients(id) on delete cascade,
  client_user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
create index client_links_user_idx on public.client_links(client_user_id);
alter table public.client_links enable row level security;
revoke all on public.client_links from public,anon,authenticated;
grant all on public.client_links to service_role;
-- Only the narrow shared view functions read this mapping. No direct client table access.

-- SECURITY DEFINER helpers are in an unexposed schema, have fixed search paths, check the JWT identity
-- and role, and return only curated shared columns. Public entry functions are SECURITY INVOKER.
create function briefflow_private.shared_projects()
returns table(id uuid,name text,description text,status public.project_status,start_date date,deadline date,total_tasks integer,done_tasks integer)
language sql stable security definer set search_path='' as $$
 select p.id,p.name,p.description,p.status,p.start_date,p.deadline,
   (select count(*)::integer from public.tasks t where t.project_id=p.id and t.client_visible),
   (select count(*)::integer from public.tasks t where t.project_id=p.id and t.client_visible and t.status='COMPLETED')
 from public.projects p join public.client_links l on l.client_id=p.client_id
 where p.shared_with_client and l.client_user_id=(select auth.uid())
   and exists(select 1 from public.user_roles r where r.user_id=(select auth.uid()) and r.role='client')
 order by p.created_at desc;
$$;
create function briefflow_private.shared_tasks()
returns table(id uuid,project_id uuid,project_name text,title text,description text,status public.task_status,priority public.task_priority,due_date date,phase text)
language sql stable security definer set search_path='' as $$
 select t.id,p.id,p.name,t.title,t.description,t.status,t.priority,t.due_date,t.phase
 from public.tasks t join public.projects p on p.id=t.project_id join public.client_links l on l.client_id=p.client_id
 where p.shared_with_client and t.client_visible and l.client_user_id=(select auth.uid())
   and exists(select 1 from public.user_roles r where r.user_id=(select auth.uid()) and r.role='client')
 order by t.created_at desc;
$$;
revoke execute on function briefflow_private.shared_projects(),briefflow_private.shared_tasks() from public,anon;
grant execute on function briefflow_private.shared_projects(),briefflow_private.shared_tasks() to authenticated;

create function public.client_projects()
returns table(id uuid,name text,description text,status public.project_status,start_date date,deadline date,total_tasks integer,done_tasks integer)
language sql stable security invoker set search_path='' as $$select * from briefflow_private.shared_projects();$$;
create function public.client_tasks()
returns table(id uuid,project_id uuid,project_name text,title text,description text,status public.task_status,priority public.task_priority,due_date date,phase text)
language sql stable security invoker set search_path='' as $$select * from briefflow_private.shared_tasks();$$;
revoke execute on function public.client_projects(),public.client_tasks() from public,anon;
grant execute on function public.client_projects(),public.client_tasks() to authenticated;
commit;
