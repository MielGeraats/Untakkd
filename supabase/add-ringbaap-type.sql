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

-- Check: what every Ringbaap is now.
select c.id, p.username as van, c.method as soort, c.roll_style, c.created_at
from public.checkins c join public.profiles p on p.id = c.user_id
where c.ringbaap order by c.created_at;
