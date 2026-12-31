-- Non-destructive migration: map Firebase string UIDs to existing PostgreSQL workspace UUIDs.
begin;

create table if not exists public.firebase_user_mapping (
  id uuid primary key default gen_random_uuid(),
  firebase_uid text not null unique,
  workspace_user_id uuid not null unique,
  email text,
  role public.app_role not null default 'freelancer',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists firebase_user_mapping_email_idx
  on public.firebase_user_mapping (lower(email))
  where email is not null;

alter table public.firebase_user_mapping enable row level security;

revoke all on public.firebase_user_mapping from public, anon, authenticated;
grant all on public.firebase_user_mapping to service_role;

do $$
begin
  if to_regprocedure('briefflow_private.touch_updated_at()') is not null
     and not exists (
       select 1
       from pg_trigger
       where tgname = 'firebase_user_mapping_touch'
         and tgrelid = 'public.firebase_user_mapping'::regclass
     ) then
    create trigger firebase_user_mapping_touch
      before update on public.firebase_user_mapping
      for each row execute function briefflow_private.touch_updated_at();
  end if;
end $$;

commit;
