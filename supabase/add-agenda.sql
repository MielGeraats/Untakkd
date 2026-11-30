-- Run once in Supabase → SQL Editor: the Agenda.
-- Agenda: plan something, invite friends (everyone or a few), RSVP. Safe to run more than once.
create table if not exists public.events (
  id         bigint generated always as identity primary key,
  host_id    uuid not null default auth.uid() references public.profiles on delete cascade,
  title      text not null check (char_length(trim(title)) between 1 and 80),
  starts_at  timestamptz not null,
  has_time   boolean not null default true,      -- false = only a day, no time yet
  place      text check (char_length(place) <= 80),
  vibes      text[] not null default '{}',       -- what we'll do: film, AirConsole, ...
  note       text check (char_length(note) <= 500),
  everyone   boolean not null default false,     -- invited all friends
  created_at timestamptz not null default now()
);
create index if not exists events_starts_idx on public.events (starts_at);

create table if not exists public.event_invites (
  event_id     bigint not null references public.events on delete cascade,
  user_id      uuid not null references public.profiles on delete cascade,
  status       text not null default 'invited' check (status in ('invited', 'going', 'maybe', 'declined')),
  created_at   timestamptz not null default now(),
  responded_at timestamptz,
  primary key (event_id, user_id)
);
create index if not exists event_invites_user_idx on public.event_invites (user_id, created_at desc);

-- who may see an event: the host and everyone invited (security definer, so the two tables' rules don't loop)
create or replace function public.can_see_event(eid bigint)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from events e where e.id = eid and e.host_id = auth.uid())
      or exists (select 1 from event_invites i where i.event_id = eid and i.user_id = auth.uid());
$$;
revoke execute on function public.can_see_event(bigint) from public, anon;
grant  execute on function public.can_see_event(bigint) to authenticated;

alter table public.events        enable row level security;
alter table public.event_invites enable row level security;

drop policy if exists "events visible" on public.events;
drop policy if exists "events create"  on public.events;
drop policy if exists "events edit"    on public.events;
drop policy if exists "events delete"  on public.events;
-- (host_id is checked on the row itself, so "insert ... returning" works on a brand-new plan)
create policy "events visible" on public.events for select to authenticated using (host_id = auth.uid() or public.can_see_event(id));
create policy "events create"  on public.events for insert to authenticated with check (host_id = auth.uid());
create policy "events edit"    on public.events for update to authenticated using (host_id = auth.uid()) with check (host_id = auth.uid());
create policy "events delete"  on public.events for delete to authenticated using (host_id = auth.uid());

drop policy if exists "invites visible" on public.event_invites;
drop policy if exists "invites send"    on public.event_invites;
drop policy if exists "invites answer"  on public.event_invites;
drop policy if exists "invites remove"  on public.event_invites;
-- everyone at the event sees who else is invited and who's coming
create policy "invites visible" on public.event_invites for select to authenticated using (public.can_see_event(event_id));
-- only the host invites, and only themselves or friends
create policy "invites send" on public.event_invites for insert to authenticated with check (
  exists (select 1 from public.events e where e.id = event_id and e.host_id = auth.uid())
  and (user_id = auth.uid() or public.are_friends(auth.uid(), user_id))
);
-- you answer your own invite
create policy "invites answer" on public.event_invites for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "invites remove" on public.event_invites for delete to authenticated using (
  user_id = auth.uid() or exists (select 1 from public.events e where e.id = event_id and e.host_id = auth.uid())
);

grant select, insert, delete on public.events, public.event_invites to authenticated;
grant update (title, starts_at, has_time, place, vibes, note, everyone) on public.events to authenticated;
grant update (status, responded_at) on public.event_invites to authenticated;
grant usage, select on all sequences in schema public to authenticated;

notify pgrst, 'reload schema';
