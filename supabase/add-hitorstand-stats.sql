-- Run once in Supabase → SQL Editor: Hit or Stand stats.
-- Hit or Stand stats per player (public, like the other stats). Only changed through record_hos(). Safe to run more than once.
create table if not exists public.hos_stats (
  user_id       uuid primary key default auth.uid() references public.profiles on delete cascade,
  hands         int not null default 0,
  right_answers int not null default 0,
  wrong         int not null default 0,
  best_streak   int not null default 0,
  pro_right     int not null default 0,
  blackjacks    int not null default 0,
  updated_at    timestamptz not null default now()
);
alter table public.hos_stats enable row level security;
drop policy if exists "hos stats readable" on public.hos_stats;
create policy "hos stats readable" on public.hos_stats for select to authenticated using (true);
grant select on public.hos_stats to authenticated;

-- Count one answered hand. The streak can never be higher than your number of right answers.
create or replace function public.record_hos(was_right boolean, level text, blackjack boolean, streak int)
returns public.hos_stats language plpgsql security definer set search_path = public as $$
declare r hos_stats;
begin
  if auth.uid() is null then raise exception 'not logged in'; end if;
  insert into hos_stats (user_id) values (auth.uid()) on conflict do nothing;
  update hos_stats set
    hands         = hands + 1,
    right_answers = right_answers + was_right::int,
    wrong         = wrong + (not was_right)::int,
    best_streak   = greatest(best_streak, least(greatest(streak, 0), right_answers + was_right::int)),
    pro_right     = pro_right + (was_right and level = 'pro')::int,
    blackjacks    = blackjacks + blackjack::int,
    updated_at    = now()
  where user_id = auth.uid()
  returning * into r;
  return r;
end;
$$;
revoke execute on function public.record_hos(boolean, text, boolean, int) from public, anon;
grant  execute on function public.record_hos(boolean, text, boolean, int) to authenticated;

notify pgrst, 'reload schema';
