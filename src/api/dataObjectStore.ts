/// <reference types="vite/client" />
import {
    initializeDataObjectManager,
    createDataObject,
    getDataObjectById,
} from 'supabase-dataobject-core';
import type {
    DataObject,
    DataObjectErrorHandler,
    DataObjectField,
    DataObjectOptions,
    WhereClause,
} from 'supabase-dataobject-core';
import type { SupabaseClient } from '@supabase/supabase-js';
import { reactive } from 'vue';
import { toast } from "vue3-toastify";
import "vue3-toastify/dist/index.css";
import { realtimeNotificationsService } from './realtime/notifications';

/*
 * ─── How data objects are used in this app ──────────────────────────────────────────
 *
 * 1. Every data object is created ONCE, in initDataObjects(), during app boot (main.js),
 *    before App.vue / the router / any page is imported. Consumers can therefore hold a
 *    module-level reference:
 *
 *        <script lang="ts">
 *        import { getDataObjectById } from 'supabase-dataobject-core';
 *        import { DO } from '../api/dataObjectStore';
 *        const groupDs = getDataObjectById(DO.group)!;
 *        </script>
 *
 * 2. Data objects are created with autoRefresh: false and load nothing until a page
 *    "scopes" them: ensureScope(id, { key, where }) sets the where clauses and refreshes,
 *    but only if a different key is currently loaded (or being loaded). So:
 *      - visiting a group-related page directly works: it ensures the group itself;
 *      - navigating between pages of the same group costs no requests;
 *      - two components asking for the same scope at once share one request.
 *
 * 3. `scopes` is reactive: isScopeLoaded(id, key) tells a page whether the data object
 *    currently holds data for ITS route (and isn't loading), so a page never renders
 *    the previous group's data while the new group loads.
 *
 * 4. Data objects are never disposed while the app runs (module-level references must
 *    stay valid). Instead, on sign-out / user change every data object is emptied and
 *    every scope reset (resetDataObjects), so no data leaks between users.
 */

// #region Ids

export const DO = {
    // Session (the signed-in user)
    myProfile: 'myProfile',
    userGroups: 'userGroups',
    myNotifications: 'myNotifications',
    myNotificationPreferences: 'myNotificationPreferences',
    myAchievements: 'myAchievements',
    myStats: 'myStats',

    // Across all of my groups (Home / Predictions / Leaderboards)
    upcomingMatches: 'upcomingMatches',
    myActiveGameweeks: 'myActiveGameweeks',
    myActiveMatches: 'myActiveMatches',
    myLeaderboards: 'myLeaderboards',
    myLeaderboardHistoryLatest: 'myLeaderboardHistoryLatest',

    // Every group (Groups page)
    allGroups: 'allGroups',

    // One group and its children
    group: 'group',
    groupMembers: 'groupMembers',
    groupSeasons: 'groupSeasons',
    season: 'season',
    seasonGameweeks: 'seasonGameweeks',
    gameweek: 'gameweek',
    myGameweekMatches: 'myGameweekMatches',
    match: 'match',
    predictions: 'predictions',
    gameweekLeaderboard: 'gameweekLeaderboard',
    seasonLeaderboard: 'seasonLeaderboard',
    leaderboardHistoryLatest: 'leaderboardHistoryLatest',
    leaderboardHistory: 'leaderboardHistory',
    seasonStats: 'seasonStats',
    memberAchievements: 'memberAchievements',
    memberPredictionStatus: 'memberPredictionStatus',
    groupNotificationPreferences: 'groupNotificationPreferences',
} as const;

export type DataObjectId = typeof DO[keyof typeof DO];

/** Data objects whose records are rows of my_gameweek_matches_view (match + my prediction). */
export const MATCH_DATA_OBJECTS: DataObjectId[] = [DO.myGameweekMatches, DO.myActiveMatches, DO.upcomingMatches, DO.match];

// #endregion

// #region Error handling

const errorHandler: DataObjectErrorHandler = {
    onError: (error: string) => {
        // NB: must not throw. The library calls onError from inside its own try/catch
        // blocks; throwing here turned one failure into 2-3 toasts and a rejected promise.
        console.error('Supabase error:', error);
        toast('An Error Occurred', {
            "content": error,
            "type": "error",
            "position": "top-center"
        });
    },
    onWarning: (warning: string) => {
        console.warn('Supabase warning:', warning);
        toast('Warning', {
            "content": warning,
            "type": "warning",
            "position": "top-center"
        });
    },
    onInfo: (info: string) => {
        // Fired on every create / insert / update ("... created successfully!").
        if (import.meta.env.DEV) console.debug('[dataobject]', info);
    }
};

// #endregion

// #region Scopes

export interface Scope {
    /** Identifies WHAT is loaded, e.g. `group:<id>`. Same key = same data, no reload. */
    key: string;
    where: WhereClause<any>[];
}

interface ScopeState {
    key: string | null;
    loading: boolean;
}

/** Reactive scope state per data object. Read it through isScopeLoaded(). */
export const scopes = reactive<Record<string, ScopeState>>({});
const inflight = new Map<string, { key: string; promise: Promise<void> }>();

function dataObject(id: DataObjectId): DataObject<any> {
    const d = getDataObjectById<any>(id);
    if (!d) throw new Error(`Data object '${id}' does not exist. Was initDataObjects() called?`);
    return d;
}

/**
 * Loads `scope` into a data object unless it is already loaded (or loading).
 * @param force reload even if the same scope is already loaded (e.g. "try again").
 */
export function ensureScope(id: DataObjectId, scope: Scope, force = false): Promise<void> {
    const state = scopes[id];
    const pending = inflight.get(id);

    if (!force) {
        if (pending?.key === scope.key) return pending.promise;
        if (!pending && state.key === scope.key) return Promise.resolve();
    }

    const d = dataObject(id);
    state.key = scope.key;
    state.loading = true;
    d.options.whereClauses = scope.where;

    // refresh() never rejects (errors go to errorHandler). If another scope is requested
    // while this one is in flight, the library aborts this request and resolves this
    // promise once the newest load has been applied ("latest wins").
    const promise: Promise<void> = d.refresh().finally(() => {
        if (inflight.get(id)?.promise === promise) {
            inflight.delete(id);
            state.loading = false;
        }
    });
    inflight.set(id, { key: scope.key, promise });
    return promise;
}

/** True when the data object holds the data for `key` and is not (re)loading it. */
export function isScopeLoaded(id: DataObjectId, key: string | null | undefined): boolean {
    const state = scopes[id];
    return !!key && state?.key === key && !state.loading;
}

/** Forget what a data object has loaded, so the next ensureScope() reloads it. */
export function invalidateScope(id: DataObjectId) {
    scopes[id].key = null;
}

/** Re-fetch whatever a data object currently has loaded (no-op if it has nothing). */
export function refreshScope(id: DataObjectId): Promise<void> {
    if (!scopes[id].key) return Promise.resolve();
    return dataObject(id).refresh();
}

/**
 * Empties every data object and resets every scope. Called on sign-out / user change
 * so nothing of the previous user is shown (groups_view etc. depend on auth.uid()).
 */
export function resetDataObjects() {
    for (const id of Object.values(DO)) {
        const d = getDataObjectById<any>(id);
        if (!d) continue;
        scopes[id].key = null;
        scopes[id].loading = false;
        inflight.delete(id);
        d.options.whereClauses = [];
        d.data = [];
        d.currentRecord = undefined;
    }
}

// #endregion

// #region Lookups
// Records some page already loaded, used to pick the cheapest scope for a child page
// (e.g. the gameweek page of the active gameweek reuses what the group page loaded).

const ds = (id: DataObjectId) => getDataObjectById<any>(id);

/** A gameweek (gameweeks_with_group row) if any data object already has it. */
export function findGameweek(gameweekId: string | null | undefined): any | undefined {
    if (!gameweekId) return undefined;
    const current = ds(DO.gameweek)?.currentRecord;
    if (current?.id === gameweekId) return current;
    return ds(DO.seasonGameweeks)?.getRecordById(gameweekId)
        ?? ds(DO.myActiveGameweeks)?.getRecordById(gameweekId);
}

/** A season (season_with_group row) if any data object already has it. */
export function findSeason(seasonId: string | null | undefined): any | undefined {
    if (!seasonId) return undefined;
    const current = ds(DO.season)?.currentRecord;
    if (current?.id === seasonId) return current;
    return ds(DO.groupSeasons)?.getRecordById(seasonId);
}

/** Whether `seasonId` is the active season of `groupId`, from whatever is loaded. */
function isActiveSeason(groupId: string | null | undefined, seasonId: string | null | undefined): boolean {
    if (!seasonId) return true;
    const group = ds(DO.group)?.currentRecord;
    if (groupId && group?.id === groupId) return group.active_season_id === seasonId;
    const season = findSeason(seasonId);
    return !!season && (season.is_active === 1 || season.is_active === true);
}

/** Ids of the signed-in user's groups (sorted, so the scope key is stable). */
export function myGroupIds(): string[] {
    return (ds(DO.userGroups)?.data ?? []).map((g: any) => g.id).sort();
}

// #endregion

// #region Scope definitions
// One function per kind of scope, so every page asking for "the same data" builds the
// same key (and therefore shares the loaded data instead of re-fetching it).

const eq = (field: string, value: unknown): WhereClause<any> => ({ field, operator: 'equals', value } as WhereClause<any>);
const inList = (field: string, value: unknown[]): WhereClause<any> => ({ field, operator: 'in', value } as WhereClause<any>);

export const scopeFor = {
    // ── session ──
    myProfile: (userId: string): Scope => ({ key: `user:${userId}`, where: [eq('id', userId)] }),
    userGroups: (userId: string): Scope => ({
        key: `user:${userId}`,
        // groups_view resolves iAmMember / joinRequestSent with auth.uid()
        where: [eq('iAmMember', true), eq('joinRequestSent', false)],
    }),
    myNotifications: (userId: string): Scope => ({ key: `user:${userId}`, where: [eq('user_id', userId)] }),
    myNotificationPreferences: (userId: string): Scope => ({ key: `user:${userId}`, where: [eq('user_id', userId)] }),
    myStats: (userId: string): Scope => ({ key: `user:${userId}`, where: [eq('user_id', userId)] }),
    // user_achievement_status resolves the user with auth.uid()
    myAchievements: (userId: string): Scope => ({ key: `user:${userId}`, where: [] }),

    // ── across my groups (the key includes the ids, so joining/leaving reloads) ──
    // "now" is part of the filter, so the key changes hourly to drop started matches.
    upcomingMatches: (groupIds: string[]): Scope => ({
        key: `groups:${groupIds.join(',')}:${Math.floor(Date.now() / 3_600_000)}`,
        where: [inList('group_id', groupIds), { field: 'match_time', operator: 'greaterthan', value: new Date().toISOString() } as WhereClause<any>],
    }),
    myActiveGameweeks: (groupIds: string[]): Scope => ({
        key: `groups:${groupIds.join(',')}`,
        where: [inList('group_id', groupIds), eq('is_active', true)],
    }),
    myActiveMatches: (groupIds: string[]): Scope => ({
        key: `groups:${groupIds.join(',')}`,
        where: [inList('group_id', groupIds), eq('gameweek_is_active', true)],
    }),
    myLeaderboards: (groupIds: string[]): Scope => ({
        key: `groups:${groupIds.join(',')}`,
        where: [inList('group_id', groupIds), eq('is_active_season', true)],
    }),
    myLeaderboardHistoryLatest: (groupIds: string[]): Scope => ({
        key: `groups:${groupIds.join(',')}`,
        where: [inList('group_id', groupIds)],
    }),

    allGroups: (): Scope => ({ key: 'all', where: [] }),

    // ── one group ──
    group: (groupId: string): Scope => ({ key: `group:${groupId}`, where: [eq('id', groupId)] }),
    groupMembers: (groupId: string): Scope => ({ key: `group:${groupId}`, where: [eq('group_id', groupId)] }),
    groupSeasons: (groupId: string): Scope => ({ key: `group:${groupId}`, where: [eq('group_id', groupId)] }),
    memberPredictionStatus: (groupId: string): Scope => ({ key: `group:${groupId}`, where: [eq('group_id', groupId)] }),
    groupNotificationPreferences: (groupId: string): Scope => ({ key: `group:${groupId}`, where: [eq('group_id', groupId)] }),

    season: (seasonId: string): Scope => ({ key: `season:${seasonId}`, where: [eq('id', seasonId)] }),
    gameweek: (gameweekId: string): Scope => ({ key: `gameweek:${gameweekId}`, where: [eq('id', gameweekId)] }),
    match: (matchId: string): Scope => ({ key: `match:${matchId}`, where: [eq('id', matchId)] }),

    /**
     * Season-scoped views (gameweeks, season leaderboard) can be filtered either by
     * season_id or, for the group's ACTIVE season, by group_id + is_active_season.
     * The latter needs no season id, so the group page can load them in parallel with
     * the group itself. Both give the same rows for the active season, so the active
     * season always uses the same key, whichever way the page found out about it.
     * Pass seasonId = null for "the active season".
     */
    seasonData: (groupId: string | null | undefined, seasonId: string | null | undefined): Scope => {
        if (groupId && isActiveSeason(groupId, seasonId)) {
            return { key: `group:${groupId}:activeSeason`, where: [eq('group_id', groupId), eq('is_active_season', true)] };
        }
        return { key: `season:${seasonId}`, where: [eq('season_id', seasonId)] };
    },

    /** Matches + the current user's predictions for the active gameweek of the active season. */
    activeGameweekMatches: (groupId: string): Scope => ({
        key: `group:${groupId}:activeGameweek`,
        where: [eq('group_id', groupId), eq('is_active_season', true), eq('gameweek_is_active', true)],
    }),

    /** Standings of the active gameweek AND the one before it (weeks_from_active 0 / -1). */
    activeGameweekLeaderboards: (groupId: string): Scope => ({
        key: `group:${groupId}:activeGameweeks`,
        where: [eq('group_id', groupId), eq('is_active_season', true), inList('weeks_from_active', [0, -1])],
    }),

    /**
     * Matches (+ my predictions) of one gameweek. Reuses the group page's scope when it
     * is the active gameweek. Call once per page load (passing what is known then), so
     * the scope doesn't flip when the gameweek record arrives later.
     */
    gameweekMatches: (gameweekId: string, gameweek: any = findGameweek(gameweekId)): Scope =>
        gameweek?.is_active && gameweek?.is_active_season
            ? scopeFor.activeGameweekMatches(gameweek.group_id)
            : { key: `gameweek:${gameweekId}`, where: [eq('gameweek_id', gameweekId)] },

    /** Standings of one gameweek. Reuses the group page's scope for the active / previous gameweek. */
    gameweekLeaderboard: (gameweekId: string, gameweek: any = findGameweek(gameweekId)): Scope => {
        if (gameweek?.is_active_season) {
            const active = gameweek.is_active
                ? gameweek
                : ds(DO.seasonGameweeks)?.data.find((g: any) => g.group_id === gameweek.group_id && g.is_active_season && g.is_active);
            if (active && gameweek.week_number >= active.week_number - 1 && gameweek.week_number <= active.week_number) {
                return scopeFor.activeGameweekLeaderboards(gameweek.group_id);
            }
        }
        return { key: `gameweek:${gameweekId}`, where: [eq('gameweek_id', gameweekId)] };
    },

    matchPredictions: (matchId: string): Scope => ({ key: `match:${matchId}`, where: [eq('match_id', matchId)] }),
    gameweekPredictions: (gameweekId: string): Scope => ({ key: `gameweek:${gameweekId}`, where: [eq('gameweek_id', gameweekId)] }),
    userGameweekPredictions: (userId: string, gameweekId: string): Scope => ({
        key: `gameweek:${gameweekId}:user:${userId}`,
        where: [eq('gameweek_id', gameweekId), eq('user_id', userId)],
    }),

    leaderboardHistoryLatest: (groupId: string): Scope => ({ key: `group:${groupId}`, where: [eq('group_id', groupId)] }),
    leaderboardHistory: (seasonId: string): Scope => ({ key: `season:${seasonId}`, where: [eq('season_id', seasonId)] }),

    /** user_group_stats has no is_active_season column, so it is always scoped by id. */
    stats: (groupId: string, seasonId?: string | null): Scope => seasonId
        ? { key: `season:${seasonId}`, where: [eq('season_id', seasonId)] }
        : { key: `group:${groupId}`, where: [eq('group_id', groupId)] },

    /** Every achievement, with whether this member unlocked it in this group. */
    memberAchievements: (groupId: string, userId: string): Scope => ({
        key: `group:${groupId}:user:${userId}`,
        where: [eq('group_id', groupId), eq('user_id', userId)],
    }),
};

// #endregion

// #region Contexts
// Convenience functions that ensure everything a kind of page needs, in parallel.

/** The group itself, its members and its seasons. Needed by every group-related page. */
export function ensureGroup(groupId: string, force = false) {
    return Promise.all([
        ensureScope(DO.group, scopeFor.group(groupId), force),
        ensureScope(DO.groupMembers, scopeFor.groupMembers(groupId), force),
        ensureScope(DO.groupSeasons, scopeFor.groupSeasons(groupId), force),
    ]);
}

/** Gameweeks + leaderboard (+ movement data) of the group's active season. */
export function ensureActiveSeason(groupId: string, force = false) {
    const season = scopeFor.seasonData(groupId, null);
    return Promise.all([
        ensureScope(DO.seasonGameweeks, season, force),
        ensureScope(DO.seasonLeaderboard, season, force),
        ensureScope(DO.leaderboardHistoryLatest, scopeFor.leaderboardHistoryLatest(groupId), force),
    ]);
}

/** The active gameweek's matches (with my predictions) and its + the previous gameweek's standings. */
export function ensureActiveGameweek(groupId: string, force = false) {
    return Promise.all([
        ensureScope(DO.myGameweekMatches, scopeFor.activeGameweekMatches(groupId), force),
        ensureScope(DO.gameweekLeaderboard, scopeFor.activeGameweekLeaderboards(groupId), force),
    ]);
}

export function ensureUserGroups(userId: string, force = false) {
    return ensureScope(DO.userGroups, scopeFor.userGroups(userId), force);
}

/** Forget everything loaded for the group pages, e.g. after leaving a group or a structural change. */
export function invalidateGroupScopes() {
    const sessionScoped: DataObjectId[] = [
        DO.myProfile, DO.userGroups, DO.myNotifications, DO.myNotificationPreferences,
        DO.myAchievements, DO.myStats,
    ];
    for (const id of Object.values(DO)) {
        if (!sessionScoped.includes(id)) invalidateScope(id);
    }
}

// #endregion

// #region Init

let initPromise: Promise<void> | null = null;

/**
 * Initialises the DataObjectManager and creates every data object. Must be called once,
 * during boot, before any consumer module is imported. Calling it again is a no-op.
 * Resolves once the signed-in user's profile has loaded (as the app did before).
 */
export function initDataObjects(supabase: SupabaseClient): Promise<void> {
    if (!initPromise) initPromise = createAll(supabase);
    return initPromise;
}

async function createAll(supabase: SupabaseClient) {
    initializeDataObjectManager({
        supabaseClient: supabase,
        errorHandler,
        makeReactive: reactive,
    });

    await Promise.all(definitions.map(async ([id, options]) => {
        scopes[id] = { key: null, loading: false };
        const d = await createDataObject<any>(id, {
            recordLimit: 0,      // no client-side limit; every scope is already narrow
            ...options,
            autoRefresh: false,  // nothing loads until a page scopes it
        });
        // Safety net: an unscoped data object must never load (it would select the
        // whole view). insert/update/delete refresh internally, so guard every load.
        d?.on('beforeLoad', (event) => {
            if (!scopes[id].key) event.cancel?.();
        });
    }));

    // Keep user-dependent data in sync with the signed-in user.
    let lastUserId: string | null = null;
    const onUser = async (userId: string | null) => {
        if (userId === lastUserId) return;
        if (lastUserId !== null) {
            realtimeNotificationsService.stopNotificationsRealtime();
            resetDataObjects();
        }
        lastUserId = userId;
        if (!userId) return;

        ensureUserGroups(userId);
        ensureScope(DO.myNotifications, scopeFor.myNotifications(userId));
        realtimeNotificationsService.startNotificationsRealtime(userId, (notification) => {
            refreshScope(DO.myNotifications);
            toast(`${notification?.template_data?.header ?? 'New notification'}`, {
                "type": "success",
                "position": "top-center"
            });
        });
        await ensureScope(DO.myProfile, scopeFor.myProfile(userId));
    };
    const { data } = await supabase.auth.getSession();
    await onUser(data.session?.user?.id ?? null);
    supabase.auth.onAuthStateChange((_event, session) => { onUser(session?.user?.id ?? null); });
}

// #endregion

// #region Definitions

const fields = (names: string[]): DataObjectField<any>[] => names.map(name => ({ name }));

const groupFields = [
    'id', 'name', 'admin_id', 'created_at', 'description', 'exact_score_points',
    'correct_result_points', 'incorrect_points', 'is_public', 'max_members', 'icon_url',
    'active_season_id', 'has_pin', 'owner', 'iAmMember', 'joinRequestSent', 'member_count',
    'iAmAdmin', 'iAmOwner',
];

const groupMemberFields = [
    'id', 'user_id', 'is_admin', 'joined_at', 'has_requested', 'username', 'is_fake',
    'bg_colour', 'profile_picture_url', 'group_id',
];

const seasonFields = [
    'id', 'name', 'group_id', 'created_at', 'winner_id', 'start_date', 'end_date',
    'is_finished', 'group_name', 'admin_id', 'group_icon_url', 'group_admin_name',
    'winner_name', 'is_active', 'competition_id', 'competition_emblem_url', 'competition',
    'competition_season_id', 'exact_score_points', 'correct_result_points', 'incorrect_points',
];

const gameweekFields = [
    'id', 'group_id', 'group_name', 'week_number', 'deadline', 'created_at', 'is_locked',
    'is_active', 'is_finished', 'winner_id', 'winner_name', 'season_id', 'season_name',
    'is_active_season',
];

const myGameweekMatchFields = [
    'id', 'match_id', 'gameweek_id', 'group_id', 'season_id', 'week_number',
    'gameweek_is_active', 'is_active_season', 'api_match_id', 'home_team', 'away_team',
    'match_time', 'final_home_score', 'final_away_score', 'home_team_api_id',
    'away_team_api_id', 'competition', 'competition_emblem_url', 'home_team_crest',
    'away_team_crest', 'prediction_id', 'predicted_home_score', 'predicted_away_score',
    'prediction_is_locked', 'created_by_admin', 'my_gameweek_points',
];

const matchPredictionFields = [
    'id', 'prediction_id', 'user_id', 'username', 'bg_colour', 'profile_picture_url',
    'match_id', 'gameweek_id', 'home_team', 'away_team', 'match_time', 'final_home_score',
    'final_away_score', 'api_match_id', 'home_team_api_id', 'away_team_api_id',
    'home_crest_url', 'away_crest_url', 'predicted_home_score', 'predicted_away_score',
    'created_by_admin', 'total_points', 'total_correct_scores', 'match_points',
];

const gameweekLeaderboardFields = [
    'id', 'gameweek_id', 'group_id', 'season_id', 'week_number', 'is_active', 'is_locked',
    'is_finished', 'is_active_season', 'weeks_from_active', 'user_id', 'username',
    'bg_colour', 'profile_picture_url', 'total_points', 'total_correct_scores',
    'total_correct_results', 'updated_at', 'has_score', 'position',
];

const seasonLeaderboardFields = [
    'id', 'group_id', 'group_name', 'admin_id', 'owner_username', 'leaderboard_id', 'user_id',
    'username', 'bg_colour', 'profile_picture_url', 'total_points', 'total_correct_scores',
    'total_correct_results', 'leaderboard_last_updated', 'season_id', 'gameweek_wins',
    'membership_id', 'is_admin', 'joined_at', 'active_gameweek_user_points',
    'is_group_owner', 'is_active_season',
];

const leaderboardHistoryLatestFields = [
    'id', 'gameweek', 'username', 'user_id', 'gameweek_id', 'group_id', 'season_id',
    'total_points', 'position', 'total_correct_scores',
];

const leaderboardHistoryFields = [
    'id', 'gameweek', 'username', 'bg_colour', 'profile_picture_url', 'user_id',
    'gameweek_id', 'group_id', 'total_points', 'position', 'total_correct_scores', 'season_id',
];

const userGroupStatsFields = [
    'id', 'user_id', 'username', 'group_id', 'group_name', 'icon_url', 'season_id',
    'total_points', 'total_correct_scores', 'total_correct_results', 'gameweek_wins',
    'total_gameweeks', 'avg_points_per_gameweek', 'correct_score_ratio_percent',
];

const profileFields = [
    'id', 'username', 'profile_picture_url', 'bg_colour', 'email', 'favourite_group_id',
    'favourite_group', 'favourite_group_icon_url',
];

const notificationFields = [
    'id', 'created_at', 'user_id', 'username', 'group_id', 'group_name', 'group_icon_url',
    'template_data', 'type', 'read', 'priority', 'expires_at', 'link',
];

const notificationPreferenceFields = [
    'id', 'created_at', 'user_id', 'group_id', 'allow_push', 'type', 'allow_email',
];

const groupNotificationPreferenceFields = [
    'id', 'user_id', 'username', 'type', 'allow_push', 'group_id', 'profile_picture_url', 'bg_colour',
];

const achievementFields = [
    'id', 'achievement_id', 'code', 'name', 'description', 'scope', 'icon', 'is_hidden',
    'user_achievement_id', 'user_id', 'context_type', 'context_id', 'awarded_at',
    'is_unlocked', 'unlock_percentage',
];

const memberAchievementFields = [
    'id', 'group_id', 'user_id', 'achievement_id', 'code', 'name', 'description', 'scope',
    'icon', 'is_hidden', 'awarded_at', 'is_unlocked', 'unlock_percentage', 'viewer_has_unlocked',
];

const memberPredictionStatusFields = [
    'id', 'user_id', 'group_id', 'username', 'bg_colour', 'profile_picture_url',
    'total_matches', 'predictions_submitted', 'gameweek_id', 'gameweek',
];

const byMatchTime = { field: 'match_time', direction: 'asc' } as const;
const byPoints = [
    { field: 'total_points', direction: 'desc' },
    { field: 'total_correct_scores', direction: 'desc' },
] as const;

// `fields` must always be given: with autoRefresh: false the library would otherwise
// send a `select * limit 1` per data object at boot to infer them.
// No master/child bindings: every child can be filtered by an id the page already
// knows, so loading them side by side (one round trip) beats waiting for a master.
const definitions: Array<[DataObjectId, DataObjectOptions<any>]> = [
    // ── session ──
    [DO.myProfile, {
        viewName: 'public_users',
        tableName: 'users',
        canUpdate: true,
        fields: fields(profileFields),
        recordLimit: 1,
    }],
    [DO.userGroups, {
        viewName: 'groups_view',
        fields: fields(groupFields),
        sort: { field: 'name', direction: 'asc' },
    }],
    [DO.myNotifications, {
        viewName: 'notifications_view',
        tableName: 'notifications',
        canUpdate: true,
        canDelete: true,
        fields: fields(notificationFields),
        sort: { field: 'created_at', direction: 'desc' },
    }],
    [DO.myNotificationPreferences, {
        viewName: 'notification_preferences',
        tableName: 'notification_preferences',
        canUpdate: true,
        fields: fields(notificationPreferenceFields),
        sort: { field: 'id', direction: 'asc' },
    }],
    [DO.myAchievements, {
        viewName: 'user_achievement_status',
        fields: fields(achievementFields),
        sort: { field: 'achievement_id', direction: 'asc' },
    }],
    [DO.myStats, {
        viewName: 'user_group_stats',
        fields: fields(userGroupStatsFields),
    }],

    // ── across my groups ──
    [DO.upcomingMatches, {
        viewName: 'my_gameweek_matches_view',
        fields: fields(myGameweekMatchFields),
        sort: byMatchTime,
        recordLimit: 50,
    }],
    [DO.myActiveGameweeks, {
        viewName: 'gameweeks_with_group',
        fields: fields(gameweekFields),
    }],
    [DO.myActiveMatches, {
        viewName: 'my_gameweek_matches_view',
        fields: fields(myGameweekMatchFields),
        sort: byMatchTime,
    }],
    [DO.myLeaderboards, {
        viewName: 'group_members_and_leaderboard',
        fields: fields(seasonLeaderboardFields),
        sort: [...byPoints],
    }],
    [DO.myLeaderboardHistoryLatest, {
        viewName: 'leaderboard_history_latest_view',
        fields: fields(leaderboardHistoryLatestFields),
    }],
    [DO.allGroups, {
        viewName: 'groups_view',
        fields: fields(groupFields),
        sort: { field: 'created_at', direction: 'desc' },
        recordLimit: 1000,
    }],

    // ── one group ──
    [DO.group, {
        viewName: 'groups_view',
        tableName: 'groups',
        canUpdate: true,
        canDelete: true,
        fields: fields(groupFields),
        recordLimit: 1,
    }],
    [DO.groupMembers, {
        viewName: 'group_members_with_users',
        tableName: 'group_members',
        canInsert: true,
        canUpdate: true,
        canDelete: true,
        fields: fields(groupMemberFields),
        sort: { field: 'joined_at', direction: 'asc' },
    }],
    [DO.groupSeasons, {
        viewName: 'season_with_group',
        tableName: 'seasons',
        canInsert: true,
        canUpdate: true,
        canDelete: true,
        fields: fields(seasonFields),
        sort: { field: 'created_at', direction: 'desc' },
    }],
    [DO.season, {
        viewName: 'season_with_group',
        tableName: 'seasons',
        canUpdate: true,
        fields: fields(seasonFields),
        recordLimit: 1,
    }],
    [DO.seasonGameweeks, {
        viewName: 'gameweeks_with_group',
        tableName: 'gameweeks',
        canInsert: true,
        canUpdate: true,
        canDelete: true,
        fields: fields(gameweekFields),
        sort: { field: 'week_number', direction: 'asc' },
    }],
    [DO.gameweek, {
        viewName: 'gameweeks_with_group',
        tableName: 'gameweeks',
        canUpdate: true,
        canDelete: true,
        fields: fields(gameweekFields),
        recordLimit: 1,
    }],
    [DO.myGameweekMatches, {
        viewName: 'my_gameweek_matches_view',
        // id = match id: admins edit final scores / remove matches through this object.
        tableName: 'matches',
        canUpdate: true,
        canDelete: true,
        fields: fields(myGameweekMatchFields),
        sort: byMatchTime,
    }],
    [DO.match, {
        viewName: 'my_gameweek_matches_view',
        fields: fields(myGameweekMatchFields),
        recordLimit: 1,
    }],
    [DO.predictions, {
        viewName: 'match_predictions',
        fields: fields(matchPredictionFields),
        sort: byMatchTime,
    }],
    [DO.gameweekLeaderboard, {
        viewName: 'gameweek_leaderboard_view',
        fields: fields(gameweekLeaderboardFields),
        sort: [{ field: 'week_number', direction: 'desc' }, { field: 'position', direction: 'asc' }],
    }],
    [DO.seasonLeaderboard, {
        viewName: 'group_members_and_leaderboard',
        tableName: 'leaderboard',
        canInsert: true,
        canUpdate: true,
        fields: fields(seasonLeaderboardFields),
        sort: [...byPoints],
    }],
    [DO.leaderboardHistoryLatest, {
        viewName: 'leaderboard_history_latest_view',
        fields: fields(leaderboardHistoryLatestFields),
    }],
    [DO.leaderboardHistory, {
        viewName: 'leaderboard_history_view',
        fields: fields(leaderboardHistoryFields),
        sort: { field: 'gameweek', direction: 'desc' },
    }],
    [DO.seasonStats, {
        viewName: 'user_group_stats',
        fields: fields(userGroupStatsFields),
    }],
    [DO.memberAchievements, {
        viewName: 'group_member_achievements_view',
        fields: fields(memberAchievementFields),
        sort: { field: 'achievement_id', direction: 'asc' },
    }],
    [DO.memberPredictionStatus, {
        viewName: 'group_members_admin_view',
        fields: fields(memberPredictionStatusFields),
    }],
    [DO.groupNotificationPreferences, {
        viewName: 'notifications_group_preferences',
        fields: fields(groupNotificationPreferenceFields),
        sort: { field: 'id', direction: 'asc' },
    }],
];

// #endregion
