-- =====================================================================================
-- supabase-dataobject-core migration: views (part 2)
--
-- Same rules as part 1: existing views only get columns APPENDED at the end.
-- =====================================================================================


-- -------------------------------------------------------------------------------------
-- 1. match_predictions: + id (the prediction id)
--    Used by the match, gameweek-predictions, user-gameweek-predictions and
--    user-group-profile pages (one data object, scoped per page).
-- -------------------------------------------------------------------------------------
create or replace view public.match_predictions as
 SELECT p.id AS prediction_id,
    p.user_id,
    u.username,
    u.bg_colour,
    u.profile_picture_url,
    p.match_id,
    m.gameweek_id,
    m.home_team,
    m.away_team,
    m.match_time,
    m.final_home_score,
    m.final_away_score,
    m.api_match_id,
    m.home_team_api_id,
    m.away_team_api_id,
    home_club.crest_url AS home_crest_url,
    away_club.crest_url AS away_crest_url,
    p.predicted_home_score,
    p.predicted_away_score,
    p.created_by_admin,
    s.total_points,
    s.total_correct_scores,
        CASE
            WHEN p.predicted_home_score IS NULL OR p.predicted_away_score IS NULL OR m.final_home_score IS NULL OR m.final_away_score IS NULL THEN NULL::text
            WHEN p.predicted_home_score = m.final_home_score AND p.predicted_away_score = m.final_away_score THEN '+'::text || g.exact_score_points
            WHEN
            CASE
                WHEN p.predicted_home_score > p.predicted_away_score THEN 'home'::text
                WHEN p.predicted_away_score > p.predicted_home_score THEN 'away'::text
                ELSE 'draw'::text
            END =
            CASE
                WHEN m.final_home_score > m.final_away_score THEN 'home'::text
                WHEN m.final_away_score > m.final_home_score THEN 'away'::text
                ELSE 'draw'::text
            END THEN '+'::text || g.correct_result_points
            WHEN g.incorrect_points IS NOT NULL AND g.incorrect_points <> 0 THEN '-'::text || g.incorrect_points
            ELSE NULL::text
        END AS match_points,
    p.id AS id
   FROM predictions p
     JOIN users u ON u.id = p.user_id
     JOIN matches m ON m.id = p.match_id
     LEFT JOIN gameweeks gw ON gw.id = m.gameweek_id
     LEFT JOIN groups g ON g.id = gw.group_id
     LEFT JOIN clubs home_club ON home_club.api_club_id = m.home_team_api_id
     LEFT JOIN clubs away_club ON away_club.api_club_id = m.away_team_api_id
     LEFT JOIN scores s ON s.gameweek_id = m.gameweek_id AND s.user_id = p.user_id;


-- -------------------------------------------------------------------------------------
-- 2. group_members_admin_view: + id (membership + gameweek, as a member can appear
--    once per active gameweek)
-- -------------------------------------------------------------------------------------
create or replace view public.group_members_admin_view as
 SELECT gm.user_id,
    gm.group_id,
    u.username,
    u.bg_colour,
    u.profile_picture_url,
    ( SELECT count(m.id) AS count
           FROM matches m
          WHERE m.gameweek_id = gw.id) AS total_matches,
    ( SELECT count(p.id) AS count
           FROM predictions p
             JOIN matches m ON m.id = p.match_id
          WHERE m.gameweek_id = gw.id AND p.predicted_home_score IS NOT NULL AND p.predicted_away_score IS NOT NULL AND p.user_id = u.id) AS predictions_submitted,
    gw.id AS gameweek_id,
    gw.week_number AS gameweek,
    gm.id::text || ':' || gw.id::text AS id
   FROM group_members gm
     JOIN users u ON u.id = gm.user_id
     JOIN groups g ON g.id = gm.group_id
     JOIN gameweeks gw ON gw.group_id = gm.group_id
  WHERE gw.is_active = true;


-- -------------------------------------------------------------------------------------
-- 3. user_achievement_status: + id
--    The user_achievements row id when unlocked, otherwise one per locked achievement.
--    (achievement_id alone is not unique: an achievement can be awarded in several
--    contexts, e.g. per group.)
-- -------------------------------------------------------------------------------------
create or replace view public.user_achievement_status as
 WITH total_users AS (
         SELECT count(*)::double precision AS total
           FROM users
          WHERE users.is_fake IS FALSE
        ), achievement_unlocks AS (
         SELECT ua_1.achievement_id,
            count(DISTINCT ua_1.user_id)::double precision AS unlocked_count
           FROM user_achievements ua_1
             JOIN users u ON u.id = ua_1.user_id
          WHERE u.is_fake IS FALSE
          GROUP BY ua_1.achievement_id
        )
 SELECT a.id AS achievement_id,
    a.code,
    a.name,
    a.description,
    a.scope,
    a.icon,
    a.is_hidden,
    ua.id AS user_achievement_id,
    ua.user_id,
    ua.context_type,
    ua.context_id,
    ua.awarded_at,
    ua.id IS NOT NULL AS is_unlocked,
    COALESCE(round((au.unlocked_count / tu.total * 100::double precision)::numeric, 2), 0::numeric) AS unlock_percentage,
    COALESCE(ua.id::text, 'locked:' || a.id::text) AS id
   FROM achievements a
     LEFT JOIN user_achievements ua ON ua.achievement_id = a.id AND ua.user_id = auth.uid()
     LEFT JOIN achievement_unlocks au ON au.achievement_id = a.id
     CROSS JOIN total_users tu;


-- -------------------------------------------------------------------------------------
-- 4. my_gameweek_matches_view: + my_gameweek_points
--    The current user's total points for the match's gameweek (scores table), shown
--    in the header of a locked gameweek's predictions (Predictions / Season pages).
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
    p.created_by_admin,
    my_score.total_points AS my_gameweek_points
   FROM matches m
     JOIN gameweeks gw ON gw.id = m.gameweek_id
     JOIN groups g ON g.id = gw.group_id
     LEFT JOIN predictions p ON p.match_id = m.id AND p.user_id = auth.uid()
     LEFT JOIN clubs home_club ON home_club.api_club_id = m.home_team_api_id
     LEFT JOIN clubs away_club ON away_club.api_club_id = m.away_team_api_id
     LEFT JOIN scores my_score ON my_score.gameweek_id = m.gameweek_id AND my_score.user_id = auth.uid();
