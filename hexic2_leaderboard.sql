-- Hexic 2 online leaderboard. Run once in Supabase: SQL Editor > New query > paste > Run.
-- Safe to run again. It only adds hexic2_ names, so the Hexic HD scores are not touched.

create table if not exists public.hexic2_scores (
  player     uuid        not null,   -- private id from the player's browser, never sent to others
  mode       text        not null check (mode in ('Marathon','Timed','Survival')),
  name       text        not null check (char_length(name) between 1 and 16),
  diff       text        not null default '' check (char_length(diff) <= 24),
  score      bigint      not null check (score between 1 and 999999999999),
  level      int         not null default 1 check (level between 1 and 9999),
  stats      text        not null default '' check (stats ~ '^([0-9]{1,7}(,[0-9]{1,7}){5})?$'), -- clusters,emeralds,stars,rubies,pearls,bombs
  updated_at timestamptz not null default now(),
  primary key (player, mode)         -- one row per player and mode: their best score
);
create index if not exists hexic2_scores_rank on public.hexic2_scores (mode, score desc, updated_at);

-- No direct access to the table. The game can only use the two functions below.
alter table public.hexic2_scores enable row level security;
revoke all on public.hexic2_scores from anon, authenticated;

create or replace function public.hexic2_submit(p_player uuid, p_name text, p_mode text, p_diff text, p_score bigint, p_level int, p_stats text)
returns void language sql security definer set search_path = '' as $$
  insert into public.hexic2_scores as s (player, mode, name, diff, score, level, stats)
  values (p_player, p_mode, coalesce(nullif(btrim(p_name), ''), 'Player'), coalesce(p_diff, ''), p_score, coalesce(p_level, 1), coalesce(p_stats, ''))
  on conflict (player, mode) do update set
    name       = excluded.name,
    diff       = case when excluded.score > s.score then excluded.diff  else s.diff end,
    level      = case when excluded.score > s.score then excluded.level else s.level end,
    stats      = case when excluded.score > s.score then excluded.stats else s.stats end,
    updated_at = case when excluded.score > s.score then now() else s.updated_at end,
    score      = greatest(s.score, excluded.score);
$$;

-- Ten rows of one mode, starting at p_from.
-- p_from = 0 gives the page around the caller, or nothing if they have no score.
drop function if exists public.hexic2_page(uuid, text, int);
create function public.hexic2_page(p_player uuid, p_mode text, p_from int)
returns table (place bigint, total bigint, name text, diff text, score bigint, level int, stats text, me boolean)
language sql stable security definer set search_path = '' as $$
  with r as (
    select s.*, row_number() over (order by s.score desc, s.updated_at, s.player) as place, count(*) over () as total
    from public.hexic2_scores s where s.mode = p_mode
  ), f as (
    select case when p_from > 0 then p_from::bigint
                else (select greatest(1, r.place - 4) from r where r.player = p_player) end as first
  )
  select r.place, r.total, r.name, r.diff, r.score, r.level, r.stats, r.player = p_player
  from r, f where r.place >= f.first and r.place < f.first + 10
  order by r.place;
$$;

revoke all on function public.hexic2_submit(uuid, text, text, text, bigint, int, text) from public;
revoke all on function public.hexic2_page(uuid, text, int) from public;
grant execute on function public.hexic2_submit(uuid, text, text, text, bigint, int, text) to anon, authenticated;
grant execute on function public.hexic2_page(uuid, text, int) to anon, authenticated;

notify pgrst, 'reload schema';
