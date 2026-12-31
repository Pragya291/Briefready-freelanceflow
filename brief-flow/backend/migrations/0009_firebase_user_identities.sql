-- OPTIONAL, NON-DESTRUCTIVE ADDITIVE MIGRATION (DO NOT RUN AUTOMATICALLY).
-- Maps verified Firebase Auth UIDs to existing PostgreSQL auth.users(id) UUIDs
-- so existing clients/projects/tasks/user_roles records keep working without
-- altering or deleting any existing table or column.
begin;

create table if not exists public.firebase_user_identities (
  firebase_uid text primary key check (char_length(trim(firebase_uid)) between 1 and 128),
  user_id uuid unique not null references auth.users(id) on delete cascade,
  email text check (email is null or char_length(email) <= 254),
  created_at timestamptz not null default now()
);

alter table public.firebase_user_identities enable row level security;
revoke all on public.firebase_user_identities from public, anon, authenticated;
grant all on public.firebase_user_identities to service_role;

commit;
