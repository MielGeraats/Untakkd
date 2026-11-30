-- Run once in Supabase → SQL Editor: Hit or Stand rondje (scores for friends).
-- Hit or Stand rondje: the phone's owner saves each player's answer (only for themselves or friends).
create or replace function public.record_hos_for(target uuid, was_right boolean, level text, blackjack boolean, streak int)
returns public.hos_stats language plpgsql security definer set search_path = public as $$
declare r hos_stats;
begin
  if auth.uid() is null then raise exception 'not logged in'; end if;
  if target <> auth.uid() and not public.are_friends(auth.uid(), target) then raise exception 'only for yourself or friends'; end if;
  insert into hos_stats (user_id) values (target) on conflict do nothing;
  update hos_stats set
    hands         = hands + 1,
    right_answers = right_answers + was_right::int,
    wrong         = wrong + (not was_right)::int,
    best_streak   = greatest(best_streak, least(greatest(streak, 0), right_answers + was_right::int)),
    pro_right     = pro_right + (was_right and level = 'pro')::int,
    blackjacks    = blackjacks + blackjack::int,
    updated_at    = now()
  where user_id = target
  returning * into r;
  return r;
end;
$$;
revoke execute on function public.record_hos_for(uuid, boolean, text, boolean, int) from public, anon;
grant  execute on function public.record_hos_for(uuid, boolean, text, boolean, int) to authenticated;
notify pgrst, 'reload schema';
