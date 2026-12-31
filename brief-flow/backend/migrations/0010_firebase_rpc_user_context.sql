-- Non-destructive migration: add service_role-only RPC overloads that accept
-- the backend-verified workspace user UUID (_user_id) instead of relying on Supabase auth.uid().
-- Existing authenticated-role RLS policies and 0-arg/8-arg functions remain intact.
begin;

create or replace function public.import_briefready(
  _key uuid,
  _client uuid,
  _name text,
  _budget numeric,
  _deadline date,
  _reviewed_brief jsonb,
  _tasks jsonb,
  _unresolved jsonb,
  _user_id uuid
) returns uuid
language plpgsql security invoker set search_path = '' as $$
declare
  v_user uuid := _user_id;
  v_project uuid;
  v_task jsonb;
  v_hash text;
  v_existing_hash text;
begin
  if v_user is null or not exists (
    select 1
    from public.user_roles r
    where r.user_id = v_user
      and r.role = 'freelancer'::public.app_role
  ) then
    raise exception 'Freelancer account required' using errcode = '42501';
  end if;

  if _key is null then
    raise exception 'Request key required';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(v_user::text || ':' || _key::text, 0)
  );

  v_hash := pg_catalog.md5(
    pg_catalog.jsonb_build_array(_client, _name, _budget, _deadline, _reviewed_brief, _tasks, _unresolved)::text
  );

  select project_id, request_hash
  into v_project, v_existing_hash
  from public.briefready_imports
  where user_id = v_user
    and request_key = _key;

  if found then
    if v_hash is distinct from v_existing_hash then
      raise exception 'A prior request used this key with different details. Reopen the workspace and review the previous project.';
    end if;
    return v_project;
  end if;

  if not exists (
    select 1
    from public.clients
    where id = _client
      and user_id = v_user
  ) then
    raise exception 'Choose a client in your workspace' using errcode = '42501';
  end if;

  if _name is null
     or char_length(trim(_name)) not between 1 and 150
     or _budget is null
     or _budget < 0
     or _budget > 9999999999.99 then
    raise exception 'Provide a project title and reviewed numeric budget';
  end if;

  if _reviewed_brief is null
     or jsonb_typeof(_reviewed_brief) is distinct from 'object'
     or octet_length(_reviewed_brief::text) > 200000
     or _tasks is null
     or jsonb_typeof(_tasks) is distinct from 'array'
     or jsonb_array_length(_tasks) > 100
     or _unresolved is null
     or jsonb_typeof(_unresolved) is distinct from 'array'
     or octet_length(_unresolved::text) > 100000 then
    raise exception 'Invalid or oversized brief import';
  end if;

  for v_task in select value from jsonb_array_elements(_tasks) loop
    if jsonb_typeof(v_task) is distinct from 'string'
       or char_length(trim(v_task #>> '{}')) not between 1 and 500 then
      raise exception 'Invalid task title';
    end if;
  end loop;

  insert into public.projects (
    user_id, client_id, name, description, status, budget, deadline, shared_with_client
  ) values (
    v_user,
    _client,
    trim(_name),
    'Reviewed BriefReady brief saved in private import record.',
    'ON_HOLD',
    _budget,
    _deadline,
    false
  ) returning id into v_project;

  for v_task in select value from jsonb_array_elements(_tasks) loop
    insert into public.tasks (
      user_id, project_id, title, status, priority, client_visible
    ) values (
      v_user, v_project, trim(v_task #>> '{}'), 'TODO', 'MEDIUM', false
    );
  end loop;

  insert into public.briefready_imports (
    user_id, request_key, request_hash, project_id, reviewed_brief, unresolved
  ) values (
    v_user, _key, v_hash, v_project, _reviewed_brief, _unresolved
  );

  return v_project;
end;
$$;

revoke all on function public.import_briefready(uuid, uuid, text, numeric, date, jsonb, jsonb, jsonb, uuid) from public, anon, authenticated;
grant execute on function public.import_briefready(uuid, uuid, text, numeric, date, jsonb, jsonb, jsonb, uuid) to service_role;

create or replace function briefflow_private.shared_projects_for_user(_user_id uuid)
returns table(
  id uuid,
  name text,
  description text,
  status public.project_status,
  start_date date,
  deadline date,
  total_tasks integer,
  done_tasks integer
)
language sql stable security definer set search_path = '' as $$
  select
    p.id,
    p.name,
    p.description,
    p.status,
    p.start_date,
    p.deadline,
    (select count(*)::integer from public.tasks t where t.project_id = p.id and t.client_visible),
    (select count(*)::integer from public.tasks t where t.project_id = p.id and t.client_visible and t.status = 'COMPLETED')
  from public.projects p
  join public.client_links l on l.client_id = p.client_id
  where _user_id is not null
    and p.shared_with_client
    and l.client_user_id = _user_id
    and exists (
      select 1
      from public.user_roles r
      where r.user_id = _user_id
        and r.role = 'client'::public.app_role
    )
  order by p.created_at desc;
$$;

create or replace function briefflow_private.shared_tasks_for_user(_user_id uuid)
returns table(
  id uuid,
  project_id uuid,
  project_name text,
  title text,
  description text,
  status public.task_status,
  priority public.task_priority,
  due_date date,
  phase text
)
language sql stable security definer set search_path = '' as $$
  select
    t.id,
    p.id,
    p.name,
    t.title,
    t.description,
    t.status,
    t.priority,
    t.due_date,
    t.phase
  from public.tasks t
  join public.projects p on p.id = t.project_id
  join public.client_links l on l.client_id = p.client_id
  where _user_id is not null
    and p.shared_with_client
    and t.client_visible
    and l.client_user_id = _user_id
    and exists (
      select 1
      from public.user_roles r
      where r.user_id = _user_id
        and r.role = 'client'::public.app_role
    )
  order by t.created_at desc;
$$;

revoke all on function briefflow_private.shared_projects_for_user(uuid) from public, anon, authenticated;
revoke all on function briefflow_private.shared_tasks_for_user(uuid) from public, anon, authenticated;
grant execute on function briefflow_private.shared_projects_for_user(uuid) to service_role;
grant execute on function briefflow_private.shared_tasks_for_user(uuid) to service_role;

create or replace function public.client_projects(_user_id uuid)
returns table(
  id uuid,
  name text,
  description text,
  status public.project_status,
  start_date date,
  deadline date,
  total_tasks integer,
  done_tasks integer
)
language sql stable security invoker set search_path = '' as $$
  select * from briefflow_private.shared_projects_for_user(_user_id);
$$;

create or replace function public.client_tasks(_user_id uuid)
returns table(
  id uuid,
  project_id uuid,
  project_name text,
  title text,
  description text,
  status public.task_status,
  priority public.task_priority,
  due_date date,
  phase text
)
language sql stable security invoker set search_path = '' as $$
  select * from briefflow_private.shared_tasks_for_user(_user_id);
$$;

revoke all on function public.client_projects(uuid) from public, anon, authenticated;
revoke all on function public.client_tasks(uuid) from public, anon, authenticated;
grant execute on function public.client_projects(uuid) to service_role;
grant execute on function public.client_tasks(uuid) to service_role;

commit;
