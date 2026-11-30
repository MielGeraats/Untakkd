-- Run once in Supabase → SQL Editor: Baapcoins for Hit or Stand.
-- Baapcoins 🪙 for Hit or Stand (fake money, can't be bought or cashed out). Safe to run more than once.
-- The balance is always computed here: start + earned in the app + daily bonus + game result + loans.
create table if not exists public.hos_wallet (
  user_id         uuid primary key references public.profiles on delete cascade,
  game_net        bigint not null default 0,   -- won/lost at the table (incl. book bonus)
  daily_claims    int not null default 0,
  last_daily      date,
  loans           int not null default 0,      -- Better Call Saul
  keuken_rewards  int not null default 0,      -- earned back by learning while broke
  keuken_progress int not null default 0,
  biggest_win     int not null default 0,
  peak            bigint not null default 1000,
  allin_wins      int not null default 0
);
alter table public.hos_wallet enable row level security;
drop policy if exists "wallet readable" on public.hos_wallet;
create policy "wallet readable" on public.hos_wallet for select to authenticated using (true);
grant select on public.hos_wallet to authenticated;

-- what you earned by using the app (counts everything, also from before coins existed)
create or replace function public.coins_earned(uid uuid)
returns bigint language sql stable security definer set search_path = public as $$
  select (select count(*) from checkins where user_id = uid) * 50
       + (select count(*) from baapring_results where user_id = uid) * 100
       + (select count(*) from badge_events where user_id = uid) * 250
       + (select count(*) from likes where user_id = uid) * 5;
$$;

create or replace function public.coin_balance(uid uuid)
returns bigint language sql stable security definer set search_path = public as $$
  select 1000 + public.coins_earned(uid)
       + coalesce((select daily_claims * 50 + game_net + loans * 500 + keuken_rewards * 300 from hos_wallet where user_id = uid), 0);
$$;

-- everything the app shows about someone's coins
create or replace function public.wallet(uid uuid)
returns json language sql stable security definer set search_path = public as $$
  select json_build_object(
    'user_id', uid,
    'balance', public.coin_balance(uid),
    'earned', json_build_object(
      'checkins', (select count(*) from checkins where user_id = uid) * 50,
      'baapring', (select count(*) from baapring_results where user_id = uid) * 100,
      'badges',   (select count(*) from badge_events where user_id = uid) * 250,
      'likes',    (select count(*) from likes where user_id = uid) * 5),
    'daily_claims', coalesce(w.daily_claims, 0),
    'can_claim', w.last_daily is null or w.last_daily < (now() at time zone 'Europe/Amsterdam')::date,
    'game_net', coalesce(w.game_net, 0),
    'loans', coalesce(w.loans, 0),
    'keuken_rewards', coalesce(w.keuken_rewards, 0),
    'keuken_progress', coalesce(w.keuken_progress, 0),
    'biggest_win', coalesce(w.biggest_win, 0),
    'peak', greatest(coalesce(w.peak, 1000), public.coin_balance(uid)),
    'allin_wins', coalesce(w.allin_wins, 0))
  from (select 1) one left join hos_wallet w on w.user_id = uid;
$$;

create or replace function public.wallets(uids uuid[])
returns json language sql stable security definer set search_path = public as $$
  select coalesce(json_agg(public.wallet(u)), '[]'::json) from unnest(uids) u;
$$;

create or replace function public.claim_daily()
returns json language plpgsql security definer set search_path = public as $$
declare today date := (now() at time zone 'Europe/Amsterdam')::date;
begin
  if auth.uid() is null then raise exception 'not logged in'; end if;
  insert into hos_wallet (user_id) values (auth.uid()) on conflict do nothing;
  update hos_wallet set daily_claims = daily_claims + 1, last_daily = today
   where user_id = auth.uid() and (last_daily is null or last_daily < today);
  return public.wallet(auth.uid());
end;
$$;

-- Better Call Saul: only when you're broke
create or replace function public.take_loan()
returns json language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not logged in'; end if;
  if public.coin_balance(auth.uid()) >= 10 then raise exception 'je bent niet blut'; end if;
  insert into hos_wallet (user_id) values (auth.uid()) on conflict do nothing;
  update hos_wallet set loans = loans + 1 where user_id = auth.uid();
  return public.wallet(auth.uid());
end;
$$;

-- Settle one hand for you or a friend at the table.
-- bet = 0 while broke: a right Pro hand counts towards earning coins back in the kitchen.
create or replace function public.settle_hand(target uuid, bet int, net int, allin boolean, level text, was_right boolean)
returns json language plpgsql security definer set search_path = public as $$
declare bal bigint; total int;
begin
  if auth.uid() is null then raise exception 'not logged in'; end if;
  if target <> auth.uid() and not public.are_friends(auth.uid(), target) then raise exception 'only for yourself or friends'; end if;
  insert into hos_wallet (user_id) values (target) on conflict do nothing;
  bal := public.coin_balance(target);
  if bet = 0 then
    if bal < 10 and was_right and level = 'pro' then
      update hos_wallet set keuken_progress = keuken_progress + 1 where user_id = target;
      update hos_wallet set keuken_rewards = keuken_rewards + 1, keuken_progress = 0 where user_id = target and keuken_progress >= 10;
    end if;
    return public.wallet(target);
  end if;
  if bet < 0 or bet > bal then raise exception 'zoveel heb je niet'; end if;
  if net < -2 * bet or net > 2 * bet then raise exception 'ongeldige uitkomst'; end if;
  total := net + case when was_right then round(bet * 0.1) else 0 end; -- book bonus
  update hos_wallet set
    game_net    = game_net + total,
    biggest_win = greatest(biggest_win, total),
    allin_wins  = allin_wins + (allin and net > 0)::int,
    peak        = greatest(peak, bal + total)
  where user_id = target;
  return public.wallet(target);
end;
$$;

revoke execute on function public.coins_earned(uuid), public.coin_balance(uuid), public.wallet(uuid), public.wallets(uuid[]),
  public.claim_daily(), public.take_loan(), public.settle_hand(uuid, int, int, boolean, text, boolean) from public, anon;
grant execute on function public.coins_earned(uuid), public.coin_balance(uuid), public.wallet(uuid), public.wallets(uuid[]),
  public.claim_daily(), public.take_loan(), public.settle_hand(uuid, int, int, boolean, text, boolean) to authenticated;

notify pgrst, 'reload schema';
