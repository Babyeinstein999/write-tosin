-- WriteTosin Study Tools access and usage
-- Run this once in Supabase SQL Editor for the project connected to WriteTosin.

create table if not exists public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  provider text not null,
  provider_subscription_id text unique,
  plan text not null,
  status text not null default 'inactive',
  current_period_end timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists subscriptions_user_status_idx on public.subscriptions(user_id, status);

create table if not exists public.study_tool_usage (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  tool text not null check (tool in ('flashcards', 'assignment', 'lesson')),
  used_count integer not null default 0 check (used_count >= 0),
  updated_at timestamptz not null default now(),
  unique(user_id, tool)
);

alter table public.subscriptions enable row level security;
alter table public.study_tool_usage enable row level security;
-- No client policies: these tables are accessed only by the server using the Supabase service role key.

create or replace function public.consume_study_tool(
  p_user_id uuid,
  p_tool text,
  p_free_limit integer default 1,
  p_is_admin boolean default false,
  p_consume boolean default true
)
returns table(allowed boolean, plan text, used_count integer)
language plpgsql
security definer
set search_path = pg_catalog, public, auth
as $$
declare
  active_plan text;
  current_use integer;
begin
  if p_tool not in ('flashcards', 'assignment', 'lesson') then
    raise exception 'Invalid study tool';
  end if;

  if p_is_admin then
    return query select true, 'admin'::text, 0;
    return;
  end if;

  select s.plan into active_plan
  from public.subscriptions s
  where s.user_id = p_user_id
    and s.status in ('active', 'trialing')
    and (s.current_period_end is null or s.current_period_end > pg_catalog.now())
  order by s.updated_at desc
  limit 1;

  if active_plan in ('premium', 'starter', 'plus', 'pro') then
    return query select true, 'premium'::text, 0;
    return;
  end if;

  insert into public.study_tool_usage(user_id, tool, used_count)
  values (p_user_id, p_tool, 0)
  on conflict (user_id, tool) do nothing;

  select u.used_count into current_use
  from public.study_tool_usage u
  where u.user_id = p_user_id and u.tool = p_tool
  for update;

  if coalesce(current_use, 0) >= p_free_limit then
    return query select false, 'free'::text, coalesce(current_use, 0);
  elsif p_consume then
    update public.study_tool_usage u
    set used_count = u.used_count + 1, updated_at = pg_catalog.now()
    where u.user_id = p_user_id and u.tool = p_tool
    returning u.used_count into current_use;
    return query select true, 'free'::text, current_use;
  else
    return query select true, 'free'::text, coalesce(current_use, 0);
  end if;
end;
$$;

revoke all on function public.consume_study_tool(uuid, text, integer, boolean, boolean) from public, anon, authenticated;
grant execute on function public.consume_study_tool(uuid, text, integer, boolean, boolean) to service_role;
