-- Accounts, invites and match results for Runes Mahjong King.
-- Tables are locked by default: every permission a player has is written out below.

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

-- ---------------------------------------------------------------- tables

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  -- 2 to 12 characters, no spaces at the ends, no control characters or angle brackets.
  name text not null check (char_length(name) between 2 and 12 and name = btrim(name) and name !~ '[[:cntrl:]<>]'),
  icon text not null check (icon ~ '^[A-Za-z0-9-]{1,20}$'),
  is_owner boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.invites (
  code_hash text primary key,
  makes_owner boolean not null default false,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  used_by uuid references auth.users (id) on delete set null,
  used_at timestamptz
);

create table public.matches (
  id uuid primary key default gen_random_uuid(),
  code text not null,
  kind text not null check (kind in ('friends', 'normal')),
  mode text not null check (mode in ('normal', 'rune')),
  length text not null check (length in ('east', 'half')),
  started_at timestamptz not null,
  ended_at timestamptz not null,
  unique (code, started_at)
);

create table public.match_players (
  match_id uuid not null references public.matches (id) on delete cascade,
  seat smallint not null check (seat between 0 and 3),
  -- Empty for bots, and for players whose account has been deleted.
  user_id uuid references public.profiles (id) on delete set null,
  is_bot boolean not null,
  points integer not null,
  place smallint not null check (place between 1 and 4),
  runes text[] not null default '{}',
  -- What they did, for their profile. "patterns" counts each type of 糊 they won with.
  hands smallint not null default 0,
  wins smallint not null default 0,
  self_draws smallint not null default 0,
  deal_ins smallint not null default 0,
  best_faan smallint not null default 0,
  patterns jsonb not null default '{}',
  primary key (match_id, seat)
);
create index match_players_user on public.match_players (user_id);

alter table public.profiles enable row level security;
alter table public.invites enable row level security;
alter table public.matches enable row level security;
alter table public.match_players enable row level security;

revoke all on public.profiles, public.invites, public.matches, public.match_players from public, anon, authenticated;

-- ---------------------------------------------------------------- who may do what

-- A member is someone who has redeemed an invite.
create function private.is_member() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = (select auth.uid()))
$$;
grant usage on schema private to authenticated;
revoke all on function private.is_member() from public, anon;
grant execute on function private.is_member() to authenticated;

grant select on public.profiles, public.matches, public.match_players to authenticated;
grant update (name, icon) on public.profiles to authenticated;

create policy "members see members" on public.profiles for select to authenticated using ((select private.is_member()));
create policy "players edit themselves" on public.profiles for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));
create policy "members see matches" on public.matches for select to authenticated using ((select private.is_member()));
create policy "members see results" on public.match_players for select to authenticated using ((select private.is_member()));
-- invites has no policies: it is only used through the functions below.

-- ---------------------------------------------------------------- invites

create function private.hash_code(code text) returns text
language sql immutable set search_path = '' as $$
  select encode(sha256(convert_to(upper(regexp_replace(code, '[^0-9A-Za-z]', '', 'g')), 'utf8')), 'hex')
$$;

create function private.make_invite(owner boolean, maker uuid) returns text
language plpgsql set search_path = '' as $$
declare
  code text := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8) || substr(replace(gen_random_uuid()::text, '-', ''), 1, 4));
begin
  insert into public.invites (code_hash, makes_owner, created_by) values (private.hash_code(code), owner, maker);
  return substr(code, 1, 4) || '-' || substr(code, 5, 4) || '-' || substr(code, 9, 4);
end $$;

-- Run once by hand in the SQL editor. The first person to use this code becomes the owner.
create function private.first_invite() returns text
language plpgsql set search_path = '' as $$
begin
  if exists (select 1 from public.profiles where is_owner) then raise exception 'There is already an owner'; end if;
  delete from public.invites where makes_owner and used_by is null;
  return private.make_invite(true, null);
end $$;
revoke all on function private.hash_code(text), private.make_invite(boolean, uuid), private.first_invite() from public, anon, authenticated;

create function public.create_invite() returns text
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.profiles where id = (select auth.uid()) and is_owner) then raise exception 'Only the owner can invite people'; end if;
  return private.make_invite(false, (select auth.uid()));
end $$;

-- Returns ok, bad-code or bad-name.
create function public.redeem_invite(code text, name text, icon text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  found_owner boolean;
begin
  if me is null then raise exception 'Sign in first'; end if;
  if exists (select 1 from public.profiles p where p.id = me) then return 'ok'; end if;
  if name is null or char_length(name) not between 2 and 12 or name <> btrim(name) or name ~ '[[:cntrl:]<>]' then return 'bad-name'; end if;
  update public.invites i set used_by = me, used_at = now()
    where i.code_hash = private.hash_code(code) and i.used_at is null and i.created_at > now() - interval '30 days'
    returning i.makes_owner into found_owner;
  if found_owner is null then return 'bad-code'; end if;
  insert into public.profiles (id, name, icon, is_owner) values (me, name, icon, found_owner);
  return 'ok';
end $$;

revoke all on function public.create_invite(), public.redeem_invite(text, text, text) from public, anon;
grant execute on function public.create_invite(), public.redeem_invite(text, text, text) to authenticated;

-- ---------------------------------------------------------------- results, saved by the game server only

create function public.record_match(report jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  saved uuid;
begin
  insert into public.matches (code, kind, mode, length, started_at, ended_at)
    values (report ->> 'code', report ->> 'kind', report ->> 'mode', report ->> 'length',
      to_timestamp((report ->> 'startedAt')::double precision / 1000), to_timestamp((report ->> 'endedAt')::double precision / 1000))
    on conflict (code, started_at) do nothing
    returning id into saved;
  if saved is null then return; end if; -- already saved
  insert into public.match_players (match_id, seat, user_id, is_bot, points, place, runes, hands, wins, self_draws, deal_ins, best_faan, patterns)
    select saved, (p ->> 'seat')::smallint, (select id from public.profiles where id = (p ->> 'userId')::uuid), p ->> 'userId' is null,
      (p ->> 'points')::integer, (p ->> 'place')::smallint, array(select jsonb_array_elements_text(p -> 'runes')),
      (p ->> 'hands')::smallint, (p ->> 'wins')::smallint, (p ->> 'selfDraws')::smallint, (p ->> 'dealIns')::smallint, (p ->> 'bestFaan')::smallint, p -> 'patterns'
    from jsonb_array_elements(report -> 'players') p;
end $$;
revoke all on function public.record_match(jsonb) from public, anon, authenticated;
grant execute on function public.record_match(jsonb) to service_role;

-- ---------------------------------------------------------------- player profiles

-- Everything on a player's card, added up from their matches. It runs with the caller's own
-- permissions, so people who are not members get nothing.
create function public.player_card(player uuid) returns jsonb
language sql stable security invoker set search_path = '' as $$
  with mine as (
    select mp.*, m.mode, m.length, m.kind, m.ended_at from public.match_players mp join public.matches m on m.id = mp.match_id where mp.user_id = player
  )
  select jsonb_build_object(
    'name', p.name, 'icon', p.icon, 'joined', p.created_at,
    'matches', (select count(*) from mine),
    'places', (select jsonb_agg((select count(*) from mine where place = n) order by n) from generate_series(1, 4) n),
    'hands', (select coalesce(sum(hands), 0) from mine),
    'wins', (select coalesce(sum(wins), 0) from mine),
    'selfDraws', (select coalesce(sum(self_draws), 0) from mine),
    'dealIns', (select coalesce(sum(deal_ins), 0) from mine),
    'bestFaan', (select coalesce(max(best_faan), 0) from mine),
    'patterns', (select coalesce(jsonb_object_agg(id, times), '{}') from (select e.key as id, sum(e.value::integer) as times from mine, jsonb_each_text(mine.patterns) e group by e.key) x),
    'runes', (select coalesce(jsonb_object_agg(id, times), '{}') from (select r as id, count(*) as times from mine, unnest(mine.runes) r group by r) x),
    'recent', (select coalesce(jsonb_agg(jsonb_build_object('mode', mode, 'length', length, 'place', place, 'points', points, 'endedAt', ended_at) order by ended_at desc), '[]')
      from (select * from mine order by ended_at desc limit 10) x)
  ) from public.profiles p where p.id = player
$$;
revoke all on function public.player_card(uuid) from public, anon;
grant execute on function public.player_card(uuid) to authenticated;

-- ---------------------------------------------------------------- private pictures and songs

insert into storage.buckets (id, name, public) values ('media', 'media', false) on conflict (id) do nothing;
create policy "members see private media" on storage.objects for select to authenticated using (bucket_id = 'media' and (select private.is_member()));
