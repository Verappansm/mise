-- Mise: run this once in Supabase → SQL Editor → New query → Run.
-- One row per project; the whole project is stored as JSON in `data`.

create table if not exists public.projects (
  id          text primary key,
  owner       uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title       text,
  data        jsonb not null,
  shared      boolean not null default false,
  updated_at  timestamptz not null default now(),
  created_at  timestamptz not null default now()
);
create index if not exists projects_owner_updated on public.projects (owner, updated_at desc);

-- Row level security: people only ever see and change their own projects.
alter table public.projects enable row level security;

drop policy if exists "read own projects"   on public.projects;
drop policy if exists "insert own projects" on public.projects;
drop policy if exists "update own projects" on public.projects;
drop policy if exists "delete own projects" on public.projects;
create policy "read own projects"   on public.projects for select using (auth.uid() = owner);
create policy "insert own projects" on public.projects for insert with check (auth.uid() = owner);
create policy "update own projects" on public.projects for update using (auth.uid() = owner) with check (auth.uid() = owner);
create policy "delete own projects" on public.projects for delete using (auth.uid() = owner);

-- Live updates between a person's devices.
do $$ begin
  alter publication supabase_realtime add table public.projects;
exception when duplicate_object then null; end $$;

-- ---------------------------------------------------------------------------
-- Review links. Someone with the link to a *shared* project can read it and
-- add notes, resolve notes, or approve / request changes. Nothing else.
-- These run as the table owner, so each one checks `shared` itself.

create or replace function public._now_ms() returns jsonb language sql stable as $$
  select to_jsonb((extract(epoch from now()) * 1000)::bigint)
$$;

create or replace function public.review_get(pid text) returns jsonb
language sql stable security definer set search_path = public as $$
  select data from projects where id = pid and shared
$$;

create or replace function public.review_add_comment(pid text, c jsonb) returns void
language plpgsql security definer set search_path = public as $$
begin
  if c->>'id' is null or length(coalesce(c->>'text', '')) = 0 or length(c->>'text') > 5000 then
    raise exception 'invalid note';
  end if;
  update projects
     set data = jsonb_set(jsonb_set(data, '{comments}', coalesce(data->'comments', '[]'::jsonb) || jsonb_build_array(c - 'resolved')), '{updatedAt}', _now_ms()),
         updated_at = now()
   where id = pid and shared
     and not exists (select 1 from jsonb_array_elements(coalesce(data->'comments', '[]'::jsonb)) e where e->>'id' = c->>'id');
end $$;

create or replace function public.review_resolve(pid text, cid text, who text) returns void
language sql security definer set search_path = public as $$
  update projects
     set data = jsonb_set(jsonb_set(data, '{comments}', (
           select coalesce(jsonb_agg(case when e->>'id' = cid and e->'resolved' is null
                                          then e || jsonb_build_object('resolved', jsonb_build_object('by', left(who, 80), 'at', _now_ms()))
                                          else e end), '[]'::jsonb)
             from jsonb_array_elements(coalesce(data->'comments', '[]'::jsonb)) e)), '{updatedAt}', _now_ms()),
         updated_at = now()
   where id = pid and shared
$$;

create or replace function public.review_decide(pid text, rnd int, st text, a jsonb) returns void
language plpgsql security definer set search_path = public as $$
begin
  if st not in ('approved', 'changes') then raise exception 'invalid decision'; end if;
  update projects
     set data = jsonb_set(jsonb_set(jsonb_set(data,
           '{rounds}', (select coalesce(jsonb_agg(case when (r->>'number')::int = rnd then r || jsonb_build_object('status', st) else r end), '[]'::jsonb)
                          from jsonb_array_elements(coalesce(data->'rounds', '[]'::jsonb)) r)),
           '{approvals}', coalesce(data->'approvals', '[]'::jsonb) || case when a is null or st <> 'approved' then '[]'::jsonb else jsonb_build_array(a) end),
           '{updatedAt}', _now_ms()),
         updated_at = now()
   where id = pid and shared;
end $$;

revoke all on function public.review_get(text), public.review_add_comment(text, jsonb), public.review_resolve(text, text, text), public.review_decide(text, int, text, jsonb) from public;
grant execute on function public.review_get(text), public.review_add_comment(text, jsonb), public.review_resolve(text, text, text), public.review_decide(text, int, text, jsonb) to anon, authenticated;
