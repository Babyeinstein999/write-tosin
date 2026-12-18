alter table public.rewrites add column if not exists title text;

drop policy if exists "Users update own rewrites" on public.rewrites;
create policy "Users update own rewrites" on public.rewrites
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
