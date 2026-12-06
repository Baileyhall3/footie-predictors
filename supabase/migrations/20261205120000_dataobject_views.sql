-- =====================================================================================
-- supabase-dataobject-core migration: views
--
-- Every change to an EXISTING view only APPENDS columns at the end (allowed by
-- CREATE OR REPLACE VIEW), so the existing columns, and anything else using them
-- (e.g. the Vercel jobs in /api), keep working unchanged.
--
-- Why: a DataObject indexes its records by `id` (getRecordById, update, delete,
-- keeping the current record across refreshes), so every view it reads needs a
-- unique `id` column. The new views let a page load all of its data in a single
-- round of parallel requests instead of a chain of dependent requests.
-- =====================================================================================


-- -------------------------------------------------------------------------------------
-- 1. gameweeks_with_group: + is_active_season
--    Lets the group page load the active season's gameweeks by group_id, in parallel
--    with the group itself, instead of waiting for groups.active_season_id first.
-- -------------------------------------------------------------------------------------
create or replace view public.gameweeks_with_group as
 SELECT gw.id,
    gw.group_id,
    g.name AS group_name,
    gw.week_number,
    gw.deadline,
    gw.created_at,
    gw.is_locked,
    gw.is_active,
    gw.is_finished,
    gw.winner_id,
    winner.username AS winner_name,
    gw.season_id,
    szn.name AS season_name,
    gw.season_id = g.active_season_id AS is_active_season
   FROM gameweeks gw
     JOIN groups g ON g.id = gw.group_id
     LEFT JOIN users winner ON winner.id = gw.winner_id
     JOIN seasons szn ON szn.id = gw.season_id;


-- -------------------------------------------------------------------------------------
-- 2. group_members_and_leaderboard: + id (the leaderboard row id)
-- -------------------------------------------------------------------------------------
create or replace view public.group_members_and_leaderboard as
 SELECT g.id AS group_id,
    g.name AS group_name,
    g.admin_id,
    owner.username AS owner_username,
    l.id AS leaderboard_id,
    l.user_id,
    u.username,
    u.bg_colour,
    u.profile_picture_url,
    l.total_points,
    l.total_correct_scores,
    l.total_correct_results,
    l.updated_at AS leaderboard_last_updated,
    l.season_id,
    l.gameweek_wins,
    gm.id AS membership_id,
    gm.is_admin,
    gm.joined_at,
    ( SELECT s.total_points
           FROM scores s
             JOIN gameweeks gw1 ON gw1.id = s.gameweek_id
          WHERE gw1.is_active = true AND s.user_id = u.id AND gw1.group_id = l.group_id
         LIMIT 1) AS active_gameweek_user_points,
    g.admin_id = u.id AS is_group_owner,
    l.season_id = g.active_season_id AS is_active_season,
    l.id AS id
   FROM leaderboard l
     JOIN groups g ON g.id = l.group_id
     JOIN users u ON u.id = l.user_id
     JOIN users owner ON owner.id = g.admin_id
     JOIN group_members gm ON gm.group_id = g.id AND gm.user_id = u.id;


-- -------------------------------------------------------------------------------------
-- 3. leaderboard_history_latest_view: + id
-- -------------------------------------------------------------------------------------
create or replace view public.leaderboard_history_latest_view as
 WITH ranked_gameweeks AS (
         SELECT leaderboard_history.group_id,
            leaderboard_history.season_id,
            leaderboard_history.gameweek,
            rank() OVER (PARTITION BY leaderboard_history.group_id, leaderboard_history.season_id ORDER BY leaderboard_history.gameweek DESC) AS gw_rank
           FROM leaderboard_history
          GROUP BY leaderboard_history.group_id, leaderboard_history.season_id, leaderboard_history.gameweek
        )
 SELECT history.gameweek,
    users.username,
    history.user_id,
    gw.id AS gameweek_id,
    history.group_id,
    history.season_id,
    history.total_points,
    history."position",
    history.total_correct_scores,
    history.id AS id
   FROM leaderboard_history history
     JOIN ranked_gameweeks rg ON history.group_id = rg.group_id AND history.season_id = rg.season_id AND history.gameweek = rg.gameweek
     JOIN users ON users.id = history.user_id
     JOIN gameweeks gw ON gw.week_number = history.gameweek AND gw.group_id = history.group_id AND gw.season_id = history.season_id
  WHERE rg.gw_rank <= 2;


-- -------------------------------------------------------------------------------------
-- 4. leaderboard_history_view: + id
-- -------------------------------------------------------------------------------------
create or replace view public.leaderboard_history_view as
 SELECT history.gameweek,
    users.username,
    users.bg_colour,
    users.profile_picture_url,
    history.user_id,
    gw.id AS gameweek_id,
    history.group_id,
    history.total_points,
    history."position",
    history.total_correct_scores,
    history.season_id,
    history.id AS id
   FROM leaderboard_history history
     JOIN users ON users.id = history.user_id
     JOIN gameweeks gw ON gw.week_number = history.gameweek AND gw.group_id = history.group_id AND gw.season_id = history.season_id;


-- -------------------------------------------------------------------------------------
-- 5. user_group_stats: + id (the leaderboard row id)
--    l.id is the leaderboard primary key, so adding it to GROUP BY does not change
--    the grouping or any of the aggregates.
-- -------------------------------------------------------------------------------------
create or replace view public.user_group_stats as
 SELECT l.user_id,
    u.username,
    l.group_id,
    g.name AS group_name,
    g.icon_url,
    l.season_id,
    l.total_points,
    l.total_correct_scores,
    l.total_correct_results,
    l.gameweek_wins,
    count(gw.id) AS total_gameweeks,
    round(
        CASE
            WHEN count(gw.id) = 0 THEN 0::numeric
            ELSE l.total_points::numeric / count(gw.id)::numeric
        END, 2) AS avg_points_per_gameweek,
    round(
        CASE
            WHEN l.total_correct_results = 0 THEN 0::numeric
            ELSE l.total_correct_scores::numeric / l.total_correct_results::numeric * 100::numeric
        END, 2) AS correct_score_ratio_percent,
    l.id AS id
   FROM leaderboard l
     JOIN users u ON u.id = l.user_id
     JOIN groups g ON g.id = l.group_id
     LEFT JOIN gameweeks gw ON gw.group_id = g.id
  GROUP BY l.id, l.user_id, u.username, l.group_id, g.name, g.icon_url, l.total_points, l.total_correct_scores, l.total_correct_results, l.gameweek_wins, l.season_id;


-- -------------------------------------------------------------------------------------
-- 6. NEW gameweek_leaderboard_view
--    Replaces leaderboardService.getGameweekScores (2 requests + client-side merge,
--    sort and position). One row per (gameweek, accepted group member), with their
--    score for that gameweek (0 if none) and their position in it.
--
--    weeks_from_active: 0 = the season's active gameweek, -1 = the one before, ...
--    so the group page can load the active AND previous gameweek standings in one
--    request: group_id = X and is_active_season and weeks_from_active in (0, -1).
--
--    has_score: whether a scores row exists (used to decide whether a gameweek
--    winner can be shown, as the old getGameweekWinner returned nothing without scores).
--
--    PARTITION BY group_id, gameweek_id so filters on either are pushed down below
--    the window function (the ranking is only computed for the requested rows).
-- -------------------------------------------------------------------------------------
create or replace view public.gameweek_leaderboard_view as
 SELECT gw.id::text || ':' || gm.user_id::text AS id,
    gw.id AS gameweek_id,
    gw.group_id,
    gw.season_id,
    gw.week_number,
    gw.is_active,
    gw.is_locked,
    gw.is_finished,
    gw.season_id = g.active_season_id AS is_active_season,
    gw.week_number - active_gw.week_number AS weeks_from_active,
    gm.user_id,
    u.username,
    u.bg_colour,
    u.profile_picture_url,
    COALESCE(s.total_points, 0) AS total_points,
    COALESCE(s.total_correct_scores, 0) AS total_correct_scores,
    COALESCE(s.total_correct_results, 0) AS total_correct_results,
    s.updated_at,
    s.id IS NOT NULL AS has_score,
    row_number() OVER (
        PARTITION BY gw.group_id, gw.id
        ORDER BY COALESCE(s.total_points, 0) DESC, COALESCE(s.total_correct_scores, 0) DESC, u.username
    ) AS "position"
   FROM gameweeks gw
     JOIN groups g ON g.id = gw.group_id
     JOIN group_members gm ON gm.group_id = gw.group_id AND COALESCE(gm.has_requested, false) = false
     JOIN users u ON u.id = gm.user_id
     LEFT JOIN scores s ON s.gameweek_id = gw.id AND s.user_id = gm.user_id
     LEFT JOIN LATERAL ( SELECT a.week_number
           FROM gameweeks a
          WHERE a.season_id = gw.season_id AND a.is_active = true
          ORDER BY a.week_number DESC
         LIMIT 1) active_gw ON true;


-- -------------------------------------------------------------------------------------
-- 7. NEW my_gameweek_matches_view
--    Replaces gameweeksService.getMatches + predictionsService.getUserGameweekPredictions
--    + mapPredictions(). One row per match, id = match id, with the CURRENT user's
--    prediction (auth.uid(), same approach as groups_view) or nulls if they have none.
--    The ScoreCard edits predicted_home_score / predicted_away_score on these records
--    directly and submits them with the existing upsert_predictions RPC.
--
--    gameweek_is_active / is_active_season let the group page load the active
--    gameweek's matches by group_id, in parallel with everything else.
-- -------------------------------------------------------------------------------------
create or replace view public.my_gameweek_matches_view as
 SELECT m.id,
    m.id AS match_id,
    m.gameweek_id,
    gw.group_id,
    gw.season_id,
    gw.week_number,
    gw.is_active AS gameweek_is_active,
    gw.season_id = g.active_season_id AS is_active_season,
    m.api_match_id,
    m.home_team,
    m.away_team,
    m.match_time,
    m.final_home_score,
    m.final_away_score,
    m.home_team_api_id,
    m.away_team_api_id,
    m.competition,
    m.competition_emblem_url,
    home_club.crest_url AS home_team_crest,
    away_club.crest_url AS away_team_crest,
    p.id AS prediction_id,
    p.predicted_home_score,
    p.predicted_away_score,
    p.is_locked AS prediction_is_locked,
    p.created_by_admin
   FROM matches m
     JOIN gameweeks gw ON gw.id = m.gameweek_id
     JOIN groups g ON g.id = gw.group_id
     LEFT JOIN predictions p ON p.match_id = m.id AND p.user_id = auth.uid()
     LEFT JOIN clubs home_club ON home_club.api_club_id = m.home_team_api_id
     LEFT JOIN clubs away_club ON away_club.api_club_id = m.away_team_api_id;


grant select on public.gameweek_leaderboard_view to anon, authenticated;
grant select on public.my_gameweek_matches_view to anon, authenticated;
