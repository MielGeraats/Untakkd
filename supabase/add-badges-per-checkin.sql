-- Badges per check-in: which badges (and level-ups) a check-in earned. Safe to run more than once.

alter table public.badge_events add column if not exists checkin_id bigint references public.checkins on delete set null;
create index if not exists badge_events_checkin_idx on public.badge_events (checkin_id);

-- You see your own badges, plus the ones on check-ins you're allowed to see (friends, rotations).
drop policy if exists "badge events own" on public.badge_events;
create policy "badge events own" on public.badge_events for select to authenticated using (
  user_id = auth.uid()
  or (checkin_id is not null and exists (select 1 from public.checkins c where c.id = checkin_id))
);

-- Old badges: link each to the check-in you posted in the 10 minutes before it (if there was one).
-- Badges from De Baapring, Hit or Stand or being tagged as roller stay without a check-in.
update public.badge_events b set checkin_id = (
  select c.id from public.checkins c
  where c.user_id = b.user_id and c.created_at <= b.created_at and c.created_at > b.created_at - interval '10 minutes'
  order by c.created_at desc limit 1
)
where b.checkin_id is null and not b.silent;

notify pgrst, 'reload schema';

-- Check: how many badges are now on a check-in.
select count(*) filter (where checkin_id is not null) as op_een_checkin, count(*) filter (where not silent) as totaal
from public.badge_events;
