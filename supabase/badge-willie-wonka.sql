-- Unique badge "Willie Wonka" for Wiet Willie.
-- Finds the account by username, ignoring spaces, underscores, dots and capitals ("wiet willie", "Wiet_Willie", ...).
update public.profiles set special_badges = array(select distinct unnest(special_badges || array['wonka']))
where lower(regexp_replace(username, '[^a-zA-Z]', '', 'g')) = 'wietwillie';

-- Check: you should see one row with 'wonka' in it. No row? Then the username is different.
select username, display_name, special_badges from public.profiles
where 'wonka' = any(special_badges) or lower(username) like '%willie%';
