-- =====================================================================================
-- Group user profile page: views
--
-- 1. NEW   group_member_achievements_view  (the Achievements section)
-- 2. FIX   user_group_stats                (average points in multi-season groups)
--
-- All-time stats need no view: they are the sum of a member's user_group_stats rows,
-- one small row per season, which the page can load for the group in one request.
-- =====================================================================================


-- -------------------------------------------------------------------------------------
-- 1. NEW group_member_achievements_view
--    user_achievement_status only returns the signed-in user's achievements (auth.uid()),
--    so it can't be used on somebody else's profile.
--
--    One row per (accepted group member, achievement), locked ones included. Always
--    filter on group_id + user_id.
--
--    An achievement counts as unlocked here if it was awarded in this group (or one of
--    its seasons / gameweeks), or if its context isn't a group at all. Ones awarded in
--    a DIFFERENT group show as locked, so other groups' activity isn't revealed.
--
--    viewer_has_unlocked: whether the signed-in user has it themselves (in any group),
--    so the page can keep hidden achievements secret from people who haven't got them.
-- -------------------------------------------------------------------------------------
create or replace view public.group_member_achievements_view as
 WITH total_users AS (
         SELECT count(*)::numeric AS total
           FROM users
          WHERE users.is_fake IS FALSE
        ), achievement_unlocks AS (
         SELECT ua.achievement_id,
            count(DISTINCT ua.user_id)::numeric AS unlocked_count
           FROM user_achievements ua
             JOIN users u ON u.id = ua.user_id
          WHERE u.is_fake IS FALSE
          GROUP BY ua.achievement_id
        )
 SELECT gm.id::text || ':' || a.id::text AS id,
    gm.group_id,
    gm.user_id,
    a.id AS achievement_id,
    a.code,
    a.name,
    a.description,
    a.scope,
    a.icon,
    a.is_hidden,
    unlocked.awarded_at,
    unlocked.id IS NOT NULL AS is_unlocked,
    COALESCE(round(au.unlocked_count / NULLIF(tu.total, 0) * 100, 2), 0) AS unlock_percentage,
    (EXISTS ( SELECT 1
           FROM user_achievements mine
          WHERE mine.achievement_id = a.id AND mine.user_id = auth.uid())) AS viewer_has_unlocked
   FROM group_members gm
     CROSS JOIN achievements a
     CROSS JOIN total_users tu
     LEFT JOIN achievement_unlocks au ON au.achievement_id = a.id
     LEFT JOIN LATERAL ( SELECT ua.id,
            ua.awarded_at
           FROM user_achievements ua
             LEFT JOIN groups cg ON cg.id = ua.context_id
             LEFT JOIN seasons cs ON cs.id = ua.context_id
             LEFT JOIN gameweeks cgw ON cgw.id = ua.context_id
          WHERE ua.user_id = gm.user_id
            AND ua.achievement_id = a.id
            AND COALESCE(cg.id, cs.group_id, cgw.group_id, gm.group_id) = gm.group_id
          ORDER BY ua.awarded_at
         LIMIT 1) unlocked ON true
  WHERE COALESCE(gm.has_requested, false) = false;

grant select on public.group_member_achievements_view to authenticated;


-- -------------------------------------------------------------------------------------
-- 2. FIX user_group_stats: total_gameweeks / avg_points_per_gameweek
--    The view joined every gameweek of the GROUP to each season's row, so once a group
--    has a second season, each season's points were divided by the gameweeks of all of
--    them. It also counted gameweeks that haven't been played yet.
--    Now: only the row's own season, and only locked gameweeks (deadline passed).
--    Columns are unchanged. Averages will go UP on every page that shows them.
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
     LEFT JOIN gameweeks gw ON gw.season_id = l.season_id AND gw.is_locked = true
  GROUP BY l.id, l.user_id, u.username, l.group_id, g.name, g.icon_url, l.total_points, l.total_correct_scores, l.total_correct_results, l.gameweek_wins, l.season_id;
