-- Ranked play: one ladder for each mode, and a leaderboard.
-- LP is worked out here, together with saving the match, so it cannot be sent in or counted twice.

alter table public.matches drop constraint matches_kind_check;
alter table public.matches add constraint matches_kind_check check (kind in ('friends', 'normal', 'ranked'));
alter table public.match_players add column lp_change smallint;

create table public.ranks (
  user_id uuid not null references public.profiles (id) on delete cascade,
  mode text not null check (mode in ('normal', 'rune')),
  -- The whole ladder as one number: 100 a division from 鐵 IV (0) to 鑽石 I (2700), then 大師 from 2800.
  points integer not null default 0 check (points >= 0),
  best integer not null default 0,
  -- Matches left in which a new tier cannot be lost.
  shield smallint not null default 0,
  -- Hidden strength, used only to adjust LP.
  mmr integer not null default 1000,
  matches integer not null default 0,
  primary key (user_id, mode)
);
create index ranks_ladder on public.ranks (mode, points desc);
alter table public.ranks enable row level security;
revoke all on public.ranks from public, anon, authenticated;
-- Everything except the hidden columns.
grant select (user_id, mode, points, best, matches) on public.ranks to authenticated;
create policy "members see ranks" on public.ranks for select to authenticated using ((select private.is_member()));

-- One step on the ladder.
create function private.after_ranked(points integer, shield integer, change integer, out new_points integer, out new_shield integer)
language plpgsql immutable set search_path = '' as $$
declare
  tier integer := least(points / 400, 7);
  lp integer := case when points >= 2800 then points - 2800 else points % 100 end;
begin
  new_shield := greatest(shield - 1, 0);
  if change >= 0 then new_points := points + change;
  elsif lp > 0 then new_points := points - least(lp, -change);
  elsif points = 0 or (shield > 0 and points = tier * 400) then new_points := points;
  else new_points := points - 25; -- the division below, at 75 LP
  end if;
  if least(new_points / 400, 7) > tier then new_shield := 3; end if;
end $$;
revoke all on function private.after_ranked(integer, integer, integer) from public, anon, authenticated;

-- Moves everyone in a saved ranked match. Returns each seat's place on the ladder before and after.
create function private.apply_ranked(saved uuid, ladder text, report jsonb) returns jsonb
language plpgsql set search_path = '' as $$
declare
  p record;
  moved record;
  change integer;
  expected double precision;
  result jsonb := '[]';
begin
  insert into public.ranks (user_id, mode) select user_id, ladder from public.match_players where match_id = saved and user_id is not null
    on conflict do nothing;
  -- Locked in a fixed order, so that two matches ending together cannot block each other.
  perform 1 from public.ranks r where r.mode = ladder and r.user_id in (select user_id from public.match_players where match_id = saved) order by r.user_id for update;
  for p in
    with table_now as (
      select mp.seat, mp.user_id, coalesce(r.mmr, 1000) as mmr, r.points, r.shield,
        -- Someone still away at the end counts as last.
        case when (select (x ->> 'absent')::boolean from jsonb_array_elements(report -> 'players') x where (x ->> 'seat')::smallint = mp.seat) then 4 else mp.place end as place
      from public.match_players mp left join public.ranks r on r.user_id = mp.user_id and r.mode = ladder where mp.match_id = saved
    )
    select me.*, (select avg(o.mmr) from table_now o where o.seat <> me.seat) as others from table_now me where me.user_id is not null order by me.seat
  loop
    change := (array[30, 12, -10, -25])[p.place] + greatest(-8, least(8, round((p.others - p.mmr) / 25)))::integer;
    select * into moved from private.after_ranked(p.points, p.shield, change);
    expected := 1 / (1 + power(10, (p.others - p.mmr)::double precision / 400));
    update public.ranks r set points = moved.new_points, best = greatest(r.best, moved.new_points), shield = moved.new_shield, matches = r.matches + 1,
      mmr = greatest(0, r.mmr + round(40 * ((4 - p.place) / 3.0 - expected)))::integer
      where r.user_id = p.user_id and r.mode = ladder;
    update public.match_players mp set lp_change = moved.new_points - p.points where mp.match_id = saved and mp.seat = p.seat;
    result := result || jsonb_build_object('seat', p.seat, 'before', p.points, 'after', moved.new_points);
  end loop;
  return result;
end $$;
revoke all on function private.apply_ranked(uuid, text, jsonb) from public, anon, authenticated;

-- The same as before, but it also moves ranks and returns them. Null when there is nothing to show.
drop function public.record_match(jsonb);
create function public.record_match(report jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  saved uuid;
begin
  insert into public.matches (code, kind, mode, length, started_at, ended_at)
    values (report ->> 'code', report ->> 'kind', report ->> 'mode', report ->> 'length',
      to_timestamp((report ->> 'startedAt')::double precision / 1000), to_timestamp((report ->> 'endedAt')::double precision / 1000))
    on conflict (code, started_at) do nothing
    returning id into saved;
  if saved is null then return null; end if; -- already saved
  insert into public.match_players (match_id, seat, user_id, is_bot, points, place, runes, hands, wins, self_draws, deal_ins, best_faan, patterns)
    select saved, (p ->> 'seat')::smallint, (select id from public.profiles where id = (p ->> 'userId')::uuid), p ->> 'userId' is null,
      (p ->> 'points')::integer, (p ->> 'place')::smallint, array(select jsonb_array_elements_text(p -> 'runes')),
      (p ->> 'hands')::smallint, (p ->> 'wins')::smallint, (p ->> 'selfDraws')::smallint, (p ->> 'dealIns')::smallint, (p ->> 'bestFaan')::smallint, p -> 'patterns'
    from jsonb_array_elements(report -> 'players') p;
  if report ->> 'kind' <> 'ranked' then return null; end if;
  return private.apply_ranked(saved, report ->> 'mode', report);
end $$;
revoke all on function public.record_match(jsonb) from public, anon, authenticated;
grant execute on function public.record_match(jsonb) to service_role;

create function public.leaderboard(ladder text) returns table (id uuid, name text, icon text, points integer, matches integer)
language sql stable security invoker set search_path = '' as $$
  select p.id, p.name, p.icon, r.points, r.matches from public.ranks r join public.profiles p on p.id = r.user_id
  where r.mode = ladder and r.matches > 0 order by r.points desc, r.matches, p.name limit 50
$$;
revoke all on function public.leaderboard(text) from public, anon;
grant execute on function public.leaderboard(text) to authenticated;

-- The player card, now with ranks and the LP of each recent match.
create or replace function public.player_card(player uuid) returns jsonb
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
    'ranks', (select coalesce(jsonb_object_agg(r.mode, jsonb_build_object('points', r.points, 'best', r.best, 'matches', r.matches)), '{}') from public.ranks r where r.user_id = player and r.matches > 0),
    'recent', (select coalesce(jsonb_agg(jsonb_build_object('kind', kind, 'lp', lp_change, 'mode', mode, 'length', length, 'place', place, 'points', points, 'endedAt', ended_at) order by ended_at desc), '[]')
      from (select * from mine order by ended_at desc limit 10) x)
  ) from public.profiles p where p.id = player
$$;
