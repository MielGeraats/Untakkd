-- =====================================================================
--  Untakkd — database schema
--  Paste this whole file into Supabase → SQL Editor → "Run".
--  Safe to run once on a fresh project.
-- =====================================================================

-- ---------- Tables ----------------------------------------------------

create table public.profiles (
  id           uuid primary key references auth.users on delete cascade,
  username     text unique check (username ~ '^[a-z0-9_]{3,20}$'),
  display_name text check (char_length(display_name) <= 40),
  avatar_url   text,
  bio          text check (char_length(bio) <= 160),
  created_at   timestamptz not null default now()
);

create table public.friendships (
  id           bigint generated always as identity primary key,
  requester_id uuid not null default auth.uid() references public.profiles on delete cascade,
  addressee_id uuid not null references public.profiles on delete cascade,
  status       text not null default 'pending' check (status in ('pending', 'accepted')),
  created_at   timestamptz not null default now(),
  check (requester_id <> addressee_id)
);
-- one friendship row per pair, regardless of who asked
create unique index friendships_pair_idx
  on public.friendships (least(requester_id, addressee_id), greatest(requester_id, addressee_id));

create table public.strains (
  id         bigint generated always as identity primary key,
  name       text not null check (char_length(trim(name)) between 1 and 60),
  type       text not null default 'unknown' check (type in ('indica', 'sativa', 'hybrid', 'unknown')),
  created_by uuid default auth.uid() references public.profiles on delete set null,
  created_at timestamptz not null default now()
);
create unique index strains_name_idx on public.strains (lower(trim(name)));

create table public.checkins (
  id         bigint generated always as identity primary key,
  user_id    uuid not null default auth.uid() references public.profiles on delete cascade,
  strain_id  bigint not null references public.strains on delete restrict,
  method     text not null default 'joint'
             check (method in ('joint', 'voorie', 'ringbaap', 'blunt', 'spliff', 'bong', 'pipe', 'vape', 'edible', 'gummy', 'other')),
  rating     numeric(2,1) not null check (rating between 0.5 and 5 and rating * 2 = floor(rating * 2)),
  bought_at  text check (char_length(bought_at) <= 80),
  smoked_at  text check (char_length(smoked_at) <= 80),
  notes      text check (char_length(notes) <= 500),
  photo_path text,
  created_at timestamptz not null default now()
);
create index checkins_created_idx on public.checkins (created_at desc);
create index checkins_user_idx    on public.checkins (user_id);
create index checkins_strain_idx  on public.checkins (strain_id);

-- who rolled it / who you smoked with: either a tagged app user OR a free-text name
create table public.checkin_people (
  id         bigint generated always as identity primary key,
  checkin_id bigint not null references public.checkins on delete cascade,
  role       text not null check (role in ('roller', 'buddy')),
  user_id    uuid references public.profiles on delete cascade,
  name       text check (char_length(name) between 1 and 40),
  check ((user_id is null) <> (name is null))
);
create index checkin_people_checkin_idx on public.checkin_people (checkin_id);
create index checkin_people_user_idx    on public.checkin_people (user_id);

create table public.likes (
  checkin_id bigint not null references public.checkins on delete cascade,
  user_id    uuid not null default auth.uid() references public.profiles on delete cascade,
  created_at timestamptz not null default now(),
  primary key (checkin_id, user_id)
);

create table public.comments (
  id         bigint generated always as identity primary key,
  checkin_id bigint not null references public.checkins on delete cascade,
  user_id    uuid not null default auth.uid() references public.profiles on delete cascade,
  body       text not null check (char_length(trim(body)) between 1 and 500),
  created_at timestamptz not null default now()
);
create index comments_checkin_idx on public.comments (checkin_id);

-- ---------- Helper functions -----------------------------------------

create or replace function public.are_friends(a uuid, b uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from friendships
    where status = 'accepted'
      and ((requester_id = a and addressee_id = b) or (requester_id = b and addressee_id = a))
  );
$$;

create or replace function public.is_tagged_in(cid bigint)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from checkin_people p where p.checkin_id = cid and p.user_id = auth.uid());
$$;

-- You can see a check-in if it's yours, a friend's, or you were tagged in it.
create or replace function public.can_see_checkin(cid bigint)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from checkins c
    where c.id = cid
      and (c.user_id = auth.uid() or are_friends(auth.uid(), c.user_id) or is_tagged_in(c.id))
  );
$$;

-- Global per-strain averages (counts every check-in, not just your friends').
create or replace function public.strain_stats()
returns table (strain_id bigint, checkin_count bigint, avg_rating numeric)
language sql stable security definer set search_path = public as $$
  select strain_id, count(*), round(avg(rating), 2) from checkins group by strain_id;
$$;

revoke execute on function public.are_friends(uuid, uuid)  from public, anon;
revoke execute on function public.can_see_checkin(bigint)  from public, anon;
revoke execute on function public.is_tagged_in(bigint)     from public, anon;
revoke execute on function public.strain_stats()           from public, anon;
grant  execute on function public.are_friends(uuid, uuid)  to authenticated;
grant  execute on function public.can_see_checkin(bigint)  to authenticated;
grant  execute on function public.is_tagged_in(bigint)     to authenticated;
grant  execute on function public.strain_stats()           to authenticated;

-- Create a profile automatically when someone signs in for the first time.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, display_name, avatar_url)
  values (
    new.id,
    left(coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name',
                  split_part(new.email, '@', 1)), 40),
    new.raw_user_meta_data ->> 'avatar_url'
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------- Row Level Security ---------------------------------------

alter table public.profiles       enable row level security;
alter table public.friendships    enable row level security;
alter table public.strains        enable row level security;
alter table public.checkins       enable row level security;
alter table public.checkin_people enable row level security;
alter table public.likes          enable row level security;
alter table public.comments       enable row level security;

-- profiles: any logged-in user can find people; you edit only yourself
create policy "profiles readable" on public.profiles for select to authenticated using (true);
create policy "profiles self update" on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

-- friendships: only the two people involved
create policy "friendships visible to members" on public.friendships for select to authenticated
  using (auth.uid() in (requester_id, addressee_id));
create policy "friendships request" on public.friendships for insert to authenticated
  with check (requester_id = auth.uid() and status = 'pending');
create policy "friendships accept" on public.friendships for update to authenticated
  using (addressee_id = auth.uid()) with check (addressee_id = auth.uid() and status = 'accepted');
create policy "friendships remove" on public.friendships for delete to authenticated
  using (auth.uid() in (requester_id, addressee_id));

-- strains: shared catalogue
create policy "strains readable" on public.strains for select to authenticated using (true);
create policy "strains add" on public.strains for insert to authenticated
  with check (created_by = auth.uid());

-- checkins
-- (checks the row's own columns, so `insert ... returning` works on brand-new rows)
create policy "checkins visible" on public.checkins for select to authenticated
  using (user_id = auth.uid() or public.are_friends(auth.uid(), user_id) or public.is_tagged_in(id));
create policy "checkins create" on public.checkins for insert to authenticated
  with check (user_id = auth.uid());
create policy "checkins edit own" on public.checkins for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "checkins delete own" on public.checkins for delete to authenticated
  using (user_id = auth.uid());

-- checkin_people: only the check-in owner tags, and only themselves or friends
create policy "people visible" on public.checkin_people for select to authenticated
  using (public.can_see_checkin(checkin_id));
create policy "people add" on public.checkin_people for insert to authenticated
  with check (
    exists (select 1 from public.checkins c where c.id = checkin_id and c.user_id = auth.uid())
    and (user_id is null or user_id = auth.uid() or public.are_friends(auth.uid(), user_id))
  );
create policy "people remove" on public.checkin_people for delete to authenticated
  using (exists (select 1 from public.checkins c where c.id = checkin_id and c.user_id = auth.uid()));

-- likes ("🔥")
create policy "likes visible" on public.likes for select to authenticated
  using (public.can_see_checkin(checkin_id));
create policy "likes add" on public.likes for insert to authenticated
  with check (user_id = auth.uid() and public.can_see_checkin(checkin_id));
create policy "likes remove" on public.likes for delete to authenticated
  using (user_id = auth.uid());

-- comments
create policy "comments visible" on public.comments for select to authenticated
  using (public.can_see_checkin(checkin_id));
create policy "comments add" on public.comments for insert to authenticated
  with check (user_id = auth.uid() and public.can_see_checkin(checkin_id));
create policy "comments remove" on public.comments for delete to authenticated
  using (
    user_id = auth.uid()
    or exists (select 1 from public.checkins c where c.id = checkin_id and c.user_id = auth.uid())
  );

-- ---------- Photo storage --------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photos', 'photos', true, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create policy "upload own photos" on storage.objects for insert to authenticated
  with check (bucket_id = 'photos' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "delete own photos" on storage.objects for delete to authenticated
  using (bucket_id = 'photos' and owner = auth.uid());

-- ---------- Table access for logged-in users --------------------------
-- Newer Supabase projects don't expose new tables to the API automatically.
-- These grants let logged-in users reach the tables; the row-level security
-- policies above still decide which rows they can see or change.
grant usage on schema public to authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;

-- Someone's friends list, visible to themselves and to their friends (so you can add each other).
create or replace function public.friends_of(uid uuid)
returns setof public.profiles language sql stable security definer set search_path = public as $$
  select p.*
  from friendships f
  join profiles p on p.id = case when f.requester_id = uid then f.addressee_id else f.requester_id end
  where f.status = 'accepted'
    and uid in (f.requester_id, f.addressee_id)
    and (uid = auth.uid() or public.are_friends(auth.uid(), uid))
  order by lower(coalesce(p.display_name, p.username, ''));
$$;
revoke execute on function public.friends_of(uuid) from public, anon;
grant  execute on function public.friends_of(uuid) to authenticated;

-- How many times someone rolled, without double counting a joint that several people checked in.
-- Roller tags for the same strain less than 3 hours apart count as one session. Within a session,
-- each check-in by the same person is a separate joint, so the session counts as the most
-- check-ins any one person posted in it.
create or replace function public.rolled_count(uid uuid)
returns integer language sql stable security definer set search_path = public as $$
  with tags as (
    select c.user_id as poster, c.strain_id, c.created_at
    from checkin_people cp
    join checkins c on c.id = cp.checkin_id
    where cp.user_id = uid and cp.role = 'roller'
  ),
  marked as (
    select *, case when created_at - lag(created_at) over (partition by strain_id order by created_at)
                        <= interval '3 hours' then 0 else 1 end as new_session
    from tags
  ),
  sessions as (
    select *, sum(new_session) over (partition by strain_id order by created_at rows unbounded preceding) as session
    from marked
  ),
  per_poster as (
    select strain_id, session, poster, count(*) as n from sessions group by strain_id, session, poster
  ),
  per_session as (
    select strain_id, session, max(n) as n from per_poster group by strain_id, session
  )
  select coalesce(sum(n), 0)::integer from per_session;
$$;
revoke execute on function public.rolled_count(uuid) from public, anon;
grant  execute on function public.rolled_count(uuid) to authenticated;

-- Sessions: a check-in can join a friend's check-in. session_of points to the first check-in
-- of the session (no foreign key, so a session stays together if that first one is deleted).
alter table public.checkins add column if not exists session_of bigint;
create index if not exists checkins_session_idx on public.checkins (session_of);

-- you can only join a session you can actually see
drop policy if exists "checkins create" on public.checkins;
create policy "checkins create" on public.checkins for insert to authenticated
  with check (user_id = auth.uid() and (session_of is null or public.can_see_checkin(session_of)));

-- Public stats: any logged-in user can see anyone's stats and badges.
-- The check-ins themselves stay friends-only; this only returns what the stats need.
create or replace function public.profile_stats_data(uid uuid)
returns json language sql stable security definer set search_path = public as $$
  select coalesce(json_agg(json_build_object(
    'id', c.id, 'user_id', c.user_id, 'strain_id', c.strain_id, 'method', c.method, 'rating', c.rating,
    'bought_at', c.bought_at, 'smoked_at', c.smoked_at, 'created_at', c.created_at,
    'strain', json_build_object('id', s.id, 'name', s.name, 'type', s.type),
    'people', coalesce((
      select json_agg(json_build_object(
        'id', cp.id, 'role', cp.role, 'user_id', cp.user_id, 'name', cp.name,
        'profile', case when p.id is null then null else json_build_object(
          'id', p.id, 'username', p.username, 'display_name', p.display_name, 'avatar_url', p.avatar_url) end))
      from checkin_people cp left join profiles p on p.id = cp.user_id
      where cp.checkin_id = c.id), '[]'::json)
  ) order by c.created_at desc), '[]'::json)
  from checkins c join strains s on s.id = c.strain_id
  where c.user_id = uid;
$$;
revoke execute on function public.profile_stats_data(uuid) from public, anon;
grant  execute on function public.profile_stats_data(uuid) to authenticated;

-- Voorie (pre-roll) as a method; already part of the create table above on fresh setups.
alter table public.checkins drop constraint if exists checkins_method_check;
alter table public.checkins add constraint checkins_method_check
  check (method in ('joint', 'voorie', 'ringbaap', 'blunt', 'spliff', 'bong', 'pipe', 'vape', 'edible', 'gummy', 'other'));

-- "Zelfde rotation" fix. Safe to run more than once (also adds the column if add-sessions.sql never ran).
alter table public.checkins add column if not exists session_of bigint;
create index if not exists checkins_session_idx on public.checkins (session_of);

-- You may join a session when you can see at least one check-in in it. The first check-in of a
-- rotation can belong to someone you're not friends with (a friend of a friend), or be deleted.
create or replace function public.can_join_session(sid bigint)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from checkins c
    where (c.id = sid or c.session_of = sid)
      and (c.user_id = auth.uid() or are_friends(auth.uid(), c.user_id) or is_tagged_in(c.id))
  );
$$;
revoke execute on function public.can_join_session(bigint) from public, anon;
grant  execute on function public.can_join_session(bigint) to authenticated;

drop policy if exists "checkins create" on public.checkins;
create policy "checkins create" on public.checkins for insert to authenticated
  with check (user_id = auth.uid() and (session_of is null or public.can_join_session(session_of)));

-- Badges: hand-out badges on profiles, and badge data in the public stats. Safe to run more than once.
alter table public.profiles add column if not exists special_badges text[] not null default '{}';

-- Users may edit their own profile, but not hand themselves badges.
revoke update on public.profiles from authenticated;
grant update (username, display_name, bio, avatar_url) on public.profiles to authenticated;

-- The first 5: OG badge for everyone, and the maker badge for the maker.
-- (adds to the existing badges instead of overwriting them, so re-running never takes a badge away)
update public.profiles set special_badges = array(select distinct unnest(special_badges || array['og']))
  where username in ('baapturner1989', 'blownouts', 'victorrastabos', 'larry', 'mielgerbaaps');
update public.profiles set special_badges = array(select distinct unnest(special_badges || array['maker']))
  where username = 'mielgerbaaps';

create or replace function public.profile_stats_data(uid uuid)
returns json language sql stable security definer set search_path = public as $$
  select coalesce(json_agg(json_build_object(
    'id', c.id, 'user_id', c.user_id, 'strain_id', c.strain_id, 'method', c.method, 'rating', c.rating,
    'bought_at', c.bought_at, 'smoked_at', c.smoked_at, 'created_at', c.created_at,
    -- for badges: whether there's a photo / notes (not the content), and rotations
    'photo_path', case when c.photo_path is not null then 'hidden' end,
    'notes', case when c.notes is not null then 'hidden' end,
    'session_of', c.session_of,
    'strain', json_build_object('id', s.id, 'name', s.name, 'type', s.type),
    'people', coalesce((
      select json_agg(json_build_object(
        'id', cp.id, 'role', cp.role, 'user_id', cp.user_id, 'name', cp.name,
        'profile', case when p.id is null then null else json_build_object(
          'id', p.id, 'username', p.username, 'display_name', p.display_name, 'avatar_url', p.avatar_url) end))
      from checkin_people cp left join profiles p on p.id = cp.user_id
      where cp.checkin_id = c.id), '[]'::json)
  ) order by c.created_at desc), '[]'::json)
  from checkins c join strains s on s.id = c.strain_id
  where c.user_id = uid;
$$;

notify pgrst, 'reload schema';

-- Notifications when someone tags you. Safe to run more than once.
-- When each tag was added (old tags get the time of their check-in).
alter table public.checkin_people add column if not exists created_at timestamptz;
update public.checkin_people cp set created_at = c.created_at
  from public.checkins c where c.id = cp.checkin_id and cp.created_at is null;
alter table public.checkin_people alter column created_at set default now();
alter table public.checkin_people alter column created_at set not null;
create index if not exists checkin_people_user_created_idx on public.checkin_people (user_id, created_at desc);

-- When you last opened your notifications (everything after this counts as new).
alter table public.profiles add column if not exists notifications_seen_at timestamptz not null default now();
grant update (notifications_seen_at) on public.profiles to authenticated;

notify pgrst, 'reload schema';

-- Gummies as a method.
alter table public.checkins drop constraint if exists checkins_method_check;
alter table public.checkins add constraint checkins_method_check
  check (method in ('joint', 'voorie', 'ringbaap', 'blunt', 'spliff', 'bong', 'pipe', 'vape', 'edible', 'gummy', 'other'));

-- De Baapring: the word-chain party game inside Untakkd. Safe to run more than once.

create table if not exists public.baapring_games (
  id         bigint generated always as identity primary key,
  host_id    uuid not null default auth.uid() references public.profiles on delete cascade,
  maastricht boolean not null default false,
  created_at timestamptz not null default now()
);

-- one row per player per game; a player is an Untakkd user or a guest with just a name
create table if not exists public.baapring_results (
  id          bigint generated always as identity primary key,
  game_id     bigint not null references public.baapring_games on delete cascade,
  user_id     uuid references public.profiles on delete cascade,
  guest_name  text check (char_length(guest_name) between 1 and 40),
  position    int not null default 0,
  poffen      int not null default 0 check (poffen >= 0),
  beurten     int not null default 0 check (beurten >= 0),
  bouncers    int not null default 0 check (bouncers >= 0),
  palindromen int not null default 0 check (palindromen >= 0),
  jillas      int not null default 0 check (jillas >= 0),
  created_at  timestamptz not null default now(),
  check ((user_id is null) <> (guest_name is null))
);
create index if not exists baapring_results_user_idx on public.baapring_results (user_id);

-- your group's own categories: visible to you and your friends
create table if not exists public.baapring_categories (
  id         bigint generated always as identity primary key,
  text       text not null check (char_length(trim(text)) between 2 and 120),
  created_by uuid not null default auth.uid() references public.profiles on delete cascade,
  created_at timestamptz not null default now()
);
create index if not exists baapring_categories_creator_idx on public.baapring_categories (created_by);

alter table public.baapring_games      enable row level security;
alter table public.baapring_results    enable row level security;
alter table public.baapring_categories enable row level security;

drop policy if exists "baapring games readable" on public.baapring_games;
drop policy if exists "baapring games host"     on public.baapring_games;
drop policy if exists "baapring games delete"   on public.baapring_games;
create policy "baapring games readable" on public.baapring_games for select to authenticated using (true);
create policy "baapring games host"     on public.baapring_games for insert to authenticated with check (host_id = auth.uid());
create policy "baapring games delete"   on public.baapring_games for delete to authenticated using (host_id = auth.uid());

-- scores are public like the other stats; only the host saves them, and only for themselves, friends or guests
drop policy if exists "baapring results readable" on public.baapring_results;
drop policy if exists "baapring results save"     on public.baapring_results;
create policy "baapring results readable" on public.baapring_results for select to authenticated using (true);
create policy "baapring results save" on public.baapring_results for insert to authenticated with check (
  exists (select 1 from public.baapring_games g where g.id = game_id and g.host_id = auth.uid())
  and (user_id is null or user_id = auth.uid() or public.are_friends(auth.uid(), user_id))
);

drop policy if exists "baapring categories visible" on public.baapring_categories;
drop policy if exists "baapring categories add"     on public.baapring_categories;
drop policy if exists "baapring categories delete"  on public.baapring_categories;
-- Admin = the profile with the 'maker' badge (only settable from the SQL Editor, not from the app).
alter table public.profiles add column if not exists special_badges text[] not null default '{}';
update public.profiles set special_badges = array(select distinct unnest(special_badges || array['maker', 'og']))
  where username = 'mielgerbaaps';
create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and 'maker' = any(special_badges));
$$;
revoke execute on function public.is_admin() from public, anon;
grant  execute on function public.is_admin() to authenticated;

-- your own + your friends' questions; the admin sees and can delete everyone's
create policy "baapring categories visible" on public.baapring_categories for select to authenticated
  using (created_by = auth.uid() or public.are_friends(auth.uid(), created_by) or public.is_admin());
create policy "baapring categories add"    on public.baapring_categories for insert to authenticated with check (created_by = auth.uid());
create policy "baapring categories delete" on public.baapring_categories for delete to authenticated
  using (created_by = auth.uid() or public.is_admin());

-- new tables need their own grants (the earlier grant only covered tables that existed then)
grant select, insert, delete on public.baapring_games, public.baapring_results, public.baapring_categories to authenticated;
grant usage, select on all sequences in schema public to authenticated;

notify pgrst, 'reload schema';

-- "The One Ringbaap to Rule Them All": handed out automatically to everyone in the rotation of the
-- very first Ringbaap check-in (posters + people tagged in it). Runs after every new check-in or tag.
create or replace function public.award_first_ringbaap()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  with first_ring as (
    select coalesce(session_of, id) as s from checkins where method = 'ringbaap' order by created_at limit 1
  ), session_checkins as (
    select c.id, c.user_id from checkins c, first_ring f where c.id = f.s or c.session_of = f.s
  ), people as (
    select user_id from session_checkins
    union
    select cp.user_id from checkin_people cp join session_checkins sc on sc.id = cp.checkin_id where cp.user_id is not null
  )
  update profiles set special_badges = array_append(special_badges, 'ringbaap1')
  where id in (select user_id from people) and not ('ringbaap1' = any(special_badges));
  return null;
end;
$$;
drop trigger if exists award_first_ringbaap_checkins on public.checkins;
create trigger award_first_ringbaap_checkins after insert or update on public.checkins
  for each statement execute function public.award_first_ringbaap();
drop trigger if exists award_first_ringbaap_people on public.checkin_people;
create trigger award_first_ringbaap_people after insert on public.checkin_people
  for each statement execute function public.award_first_ringbaap();

-- How it was rolled: normal or inside out ("iso"). Only filled when someone rolled it.
alter table public.checkins add column if not exists roll_style text check (roll_style in ('normaal', 'inside_out'));

-- Like rolled_count, but only inside-out joints (same rule: a joint checked in by several people counts once).
create or replace function public.rolled_iso_count(uid uuid)
returns integer language sql stable security definer set search_path = public as $$
  with tags as (
    select c.user_id as poster, c.strain_id, c.created_at
    from checkin_people cp
    join checkins c on c.id = cp.checkin_id
    where cp.user_id = uid and cp.role = 'roller' and c.roll_style = 'inside_out'
  ),
  marked as (
    select *, case when created_at - lag(created_at) over (partition by strain_id order by created_at)
                        <= interval '3 hours' then 0 else 1 end as new_session
    from tags
  ),
  sessions as (
    select *, sum(new_session) over (partition by strain_id order by created_at rows unbounded preceding) as session
    from marked
  ),
  per_poster as (
    select strain_id, session, poster, count(*) as n from sessions group by strain_id, session, poster
  ),
  per_session as (
    select strain_id, session, max(n) as n from per_poster group by strain_id, session
  )
  select coalesce(sum(n), 0)::integer from per_session;
$$;
revoke execute on function public.rolled_iso_count(uuid) from public, anon;
grant  execute on function public.rolled_iso_count(uuid) to authenticated;

notify pgrst, 'reload schema';

-- Badge history: one row each time you earn a badge or level up (shown in Meldingen).
-- 'silent' rows are the starting point for badges you already had before this existed.
create table if not exists public.badge_events (
  id         bigint generated always as identity primary key,
  user_id    uuid not null default auth.uid() references public.profiles on delete cascade,
  badge_id   text not null,
  level      int not null default 1,
  name       text not null,
  emoji      text not null,
  silent     boolean not null default false,
  created_at timestamptz not null default now(),
  unique (user_id, badge_id, level)
);
create index if not exists badge_events_user_idx on public.badge_events (user_id, created_at desc);
alter table public.badge_events enable row level security;
drop policy if exists "badge events own" on public.badge_events;
drop policy if exists "badge events add" on public.badge_events;
create policy "badge events own" on public.badge_events for select to authenticated using (user_id = auth.uid());
create policy "badge events add" on public.badge_events for insert to authenticated with check (user_id = auth.uid());
grant select, insert on public.badge_events to authenticated;
grant usage, select on all sequences in schema public to authenticated;
notify pgrst, 'reload schema';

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
       + (select count(*) from badge_events where user_id = uid) * 25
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
      'badges',   (select count(*) from badge_events where user_id = uid) * 25,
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

-- Ringbaap is no longer its own method but a flag on top of one: a Ringbaap is rolled ('joint',
-- normal or inside out) or a voorie. Safe to run more than once.

alter table public.checkins add column if not exists ringbaap boolean not null default false;

-- Old app versions still send method 'ringbaap': save that as a rolled Ringbaap.
create or replace function public.normalize_ringbaap()
returns trigger language plpgsql as $$
begin
  if new.method = 'ringbaap' then
    new.ringbaap := true;
    new.method := 'joint';
  end if;
  return new;
end;
$$;
drop trigger if exists normalize_ringbaap on public.checkins;
create trigger normalize_ringbaap before insert or update on public.checkins
  for each row execute function public.normalize_ringbaap();

-- "The One Ringbaap": look at the flag now.
create or replace function public.award_first_ringbaap()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  with first_ring as (
    select coalesce(session_of, id) as s from checkins where ringbaap or method = 'ringbaap' order by created_at limit 1
  ), session_checkins as (
    select c.id, c.user_id from checkins c, first_ring f where c.id = f.s or c.session_of = f.s
  ), people as (
    select user_id from session_checkins
    union
    select cp.user_id from checkin_people cp join session_checkins sc on sc.id = cp.checkin_id where cp.user_id is not null
  )
  update profiles set special_badges = array_append(special_badges, 'ringbaap1')
  where id in (select user_id from people) and not ('ringbaap1' = any(special_badges));
  return null;
end;
$$;

-- Existing Ringbaaps: all voories, except the ones mielgerbaaps rolled (tagged as roller anywhere in
-- the same rotation). Those become rolled Ringbaaps.
with miel_rolled as (
  select distinct coalesce(c.session_of, c.id) as s
  from checkins c
  join checkin_people cp on cp.checkin_id = c.id and cp.role = 'roller'
  join profiles p on p.id = cp.user_id and p.username = 'mielgerbaaps'
  where c.method = 'ringbaap'
)
update public.checkins c set
  ringbaap   = true,
  method     = case when coalesce(c.session_of, c.id) in (select s from miel_rolled) then 'joint' else 'voorie' end,
  roll_style = case when coalesce(c.session_of, c.id) in (select s from miel_rolled) then coalesce(c.roll_style, 'normaal') end
where c.method = 'ringbaap';

-- Nobody rolls a voorie: whoever was tagged as roller on a Ringbaap-voorie becomes "met" instead.
update public.checkin_people cp set role = 'buddy'
from public.checkins c
where c.id = cp.checkin_id and c.ringbaap and c.method = 'voorie' and cp.role = 'roller'
  and not exists (select 1 from public.checkin_people b where b.checkin_id = cp.checkin_id and b.role = 'buddy'
                  and b.user_id is not distinct from cp.user_id and b.name is not distinct from cp.name);
delete from public.checkin_people cp using public.checkins c
where c.id = cp.checkin_id and c.ringbaap and c.method = 'voorie' and cp.role = 'roller';

-- Public stats need the flag too.
create or replace function public.profile_stats_data(uid uuid)
returns json language sql stable security definer set search_path = public as $$
  select coalesce(json_agg(json_build_object(
    'id', c.id, 'user_id', c.user_id, 'strain_id', c.strain_id, 'method', c.method, 'ringbaap', c.ringbaap, 'rating', c.rating,
    'bought_at', c.bought_at, 'smoked_at', c.smoked_at, 'created_at', c.created_at,
    -- for badges: whether there's a photo / notes (not the content), and rotations
    'photo_path', case when c.photo_path is not null then 'hidden' end,
    'notes', case when c.notes is not null then 'hidden' end,
    'session_of', c.session_of,
    'strain', json_build_object('id', s.id, 'name', s.name, 'type', s.type),
    'people', coalesce((
      select json_agg(json_build_object(
        'id', cp.id, 'role', cp.role, 'user_id', cp.user_id, 'name', cp.name,
        'profile', case when p.id is null then null else json_build_object(
          'id', p.id, 'username', p.username, 'display_name', p.display_name, 'avatar_url', p.avatar_url) end))
      from checkin_people cp left join profiles p on p.id = cp.user_id
      where cp.checkin_id = c.id), '[]'::json)
  ) order by c.created_at desc), '[]'::json)
  from checkins c join strains s on s.id = c.strain_id
  where c.user_id = uid;
$$;

notify pgrst, 'reload schema';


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

