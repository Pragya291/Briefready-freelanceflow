-- New hackathon module. Apply after earlier FreelanceFlow migrations, on a staging DB first.
-- All inserts run with the caller's existing RLS permissions. No SECURITY DEFINER.
begin;
create table if not exists public.briefready_imports (
  user_id uuid not null default auth.uid(),
  request_key uuid not null,
  request_hash text not null,
  project_id uuid not null references public.projects(id) on delete cascade,
  reviewed_brief jsonb not null check (octet_length(reviewed_brief::text) <= 200000),
  unresolved jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  primary key(user_id, request_key)
);
alter table public.briefready_imports enable row level security;
grant select, insert on public.briefready_imports to authenticated;
revoke all on public.briefready_imports from anon;
create policy "owners read private briefs" on public.briefready_imports for select to authenticated
using (user_id = (select auth.uid()));
create policy "owners save private briefs" on public.briefready_imports for insert to authenticated
with check (user_id=(select auth.uid()) and public.my_role()='freelancer' and
exists (select 1 from public.projects p where p.id=project_id and p.user_id=(select auth.uid())));
create or replace function public.import_briefready(
  _key uuid, _client uuid, _name text, _budget numeric, _deadline date,
  _reviewed_brief jsonb, _tasks jsonb, _unresolved jsonb
) returns uuid
language plpgsql security invoker set search_path = '' as $$
declare v_user uuid:=auth.uid(); v_project uuid; v_task jsonb; v_hash text; v_existing_hash text;
begin
  if v_user is null or public.my_role() is distinct from 'freelancer'::public.app_role then
    raise exception 'Freelancer account required' using errcode='42501';
  end if;
  if _key is null then raise exception 'Request key required'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(v_user::text||':'||_key::text,0));
  v_hash := pg_catalog.md5(pg_catalog.jsonb_build_array(_client,_name,_budget,_deadline,_reviewed_brief,_tasks,_unresolved)::text);
  select project_id,request_hash into v_project,v_existing_hash from public.briefready_imports where user_id=v_user and request_key=_key;
  if found then
    if v_hash is distinct from v_existing_hash then raise exception 'A prior request used this key with different details. Reopen the workspace and review the previous project.'; end if;
    return v_project;
  end if;
  if not exists(select 1 from public.clients where id=_client and user_id=v_user) then
    raise exception 'Choose a client in your workspace' using errcode='42501';
  end if;
  if _name is null or char_length(trim(_name)) not between 1 and 150 or _budget is null or _budget < 0 or _budget > 9999999999.99 then
    raise exception 'Provide a project title and reviewed numeric budget'; end if;
  if _reviewed_brief is null or jsonb_typeof(_reviewed_brief) is distinct from 'object' or octet_length(_reviewed_brief::text)>200000
     or _tasks is null or jsonb_typeof(_tasks) is distinct from 'array' or jsonb_array_length(_tasks)>100
     or _unresolved is null or jsonb_typeof(_unresolved) is distinct from 'array' or octet_length(_unresolved::text)>100000 then
    raise exception 'Invalid or oversized brief import'; end if;
  for v_task in select value from jsonb_array_elements(_tasks) loop
    if jsonb_typeof(v_task) is distinct from 'string' or char_length(trim(v_task#>>'{}')) not between 1 and 500 then
      raise exception 'Invalid task title'; end if;
  end loop;
  -- Existing policies enforce owner and client ownership; private until the freelancer shares it.
  insert into public.projects(user_id,client_id,name,description,status,budget,deadline,shared_with_client)
    values(v_user,_client,trim(_name),'Reviewed BriefReady brief saved in private import record.','ON_HOLD',_budget,_deadline,false)
    returning id into v_project;
  for v_task in select value from jsonb_array_elements(_tasks) loop
    insert into public.tasks(user_id,project_id,title,status,priority,client_visible)
      values(v_user,v_project,trim(v_task#>>'{}'),'TODO','MEDIUM',false);
  end loop;
  insert into public.briefready_imports(user_id,request_key,request_hash,project_id,reviewed_brief,unresolved)
    values(v_user,_key,v_hash,v_project,_reviewed_brief,_unresolved);
  return v_project;
end; $$;
revoke execute on function public.import_briefready(uuid,uuid,text,numeric,date,jsonb,jsonb,jsonb) from public,anon;
grant execute on function public.import_briefready(uuid,uuid,text,numeric,date,jsonb,jsonb,jsonb) to authenticated;
commit;
