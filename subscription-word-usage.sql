-- Monthly paid rewrite word allowances for WriteTosin.
-- Apply this migration in Supabase only after the code PR has been reviewed and approved.
-- Annual subscriptions receive the same monthly allowance; usage resets on the first day
-- of each UTC calendar month.

create table if not exists public.rewrite_word_usage (
  user_id uuid not null references auth.users(id) on delete cascade,
  period_start date not null,
  used_words integer not null default 0 check (used_words >= 0),
  updated_at timestamptz not null default now(),
  primary key (user_id, period_start)
);

alter table public.rewrite_word_usage enable row level security;
-- No client policies. Only the server's service-role key may call the function.

create or replace function public.consume_rewrite_words(
  p_user_id uuid,
  p_word_count integer default 0,
  p_action text default 'check',
  p_period_start date default null
)
returns table (
  allowed boolean,
  plan text,
  used_words integer,
  limit_words integer,
  period_start date
)
language plpgsql
security definer
set search_path = pg_catalog, public, auth
as $$
declare
  active_plan text;
  word_limit integer;
  current_period date := (pg_catalog.date_trunc('month', pg_catalog.now() at time zone 'UTC'))::date;
  current_use integer := 0;
begin
  if p_user_id is null then raise exception 'User is required'; end if;
  if p_action not in ('check', 'reserve', 'release') then raise exception 'Invalid action'; end if;
  if p_word_count < 0 or p_word_count > 5000 then raise exception 'Invalid word count'; end if;

  if p_action = 'release' then
    update public.rewrite_word_usage u
      set used_words = greatest(0, u.used_words - p_word_count),
          updated_at = pg_catalog.now()
      where u.user_id = p_user_id and u.period_start = coalesce(p_period_start, current_period)
      returning u.used_words into current_use;
    return query select true, 'released'::text, coalesce(current_use, 0), 0, current_period;
    return;
  end if;

  select s.plan into active_plan
  from public.subscriptions s
  where s.user_id = p_user_id
    and s.status in ('active', 'trialing')
    and (s.current_period_end is null or s.current_period_end > pg_catalog.now())
    and s.plan in ('starter', 'plus', 'pro', 'premium')
  order by s.updated_at desc
  limit 1;

  if active_plan is null then
    return query select true, 'free'::text, 0, 0, current_period;
    return;
  end if;

  word_limit := case active_plan
    when 'starter' then 10000
    when 'plus' then 25000
    when 'pro' then 60000
    when 'premium' then 60000
    else 0
  end;

  if p_action = 'reserve' then
    insert into public.rewrite_word_usage(user_id, period_start, used_words)
      values (p_user_id, current_period, 0)
      on conflict (user_id, period_start) do nothing;

    select u.used_words into current_use
      from public.rewrite_word_usage u
      where u.user_id = p_user_id and u.period_start = current_period
      for update;

    if current_use + p_word_count > word_limit then
      return query select false, active_plan, current_use, word_limit, current_period;
      return;
    end if;

    update public.rewrite_word_usage u
      set used_words = u.used_words + p_word_count, updated_at = pg_catalog.now()
      where u.user_id = p_user_id and u.period_start = current_period
      returning u.used_words into current_use;
  else
    select u.used_words into current_use
      from public.rewrite_word_usage u
      where u.user_id = p_user_id and u.period_start = current_period;
    current_use := coalesce(current_use, 0);
  end if;

  return query select true, active_plan, coalesce(current_use, 0), word_limit, current_period;
end;
$$;

revoke all on function public.consume_rewrite_words(uuid, integer, text, date) from public, anon, authenticated;
grant execute on function public.consume_rewrite_words(uuid, integer, text, date) to service_role;
