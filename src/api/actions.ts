import { getDataObjectById } from 'supabase-dataobject-core';
import { supabase } from './supabase';
import {
    DO,
    MATCH_DATA_OBJECTS,
    ensureActiveGameweek,
    ensureActiveSeason,
    ensureGroup,
    ensureUserGroups,
    invalidateGroupScopes,
    refreshScope,
} from './dataObjectStore';
import { userStore } from '../store/userStore';
import DateUtils from '../utils/dateUtils';

/*
 * Everything that can't be expressed as a single data object operation lives here:
 * RPCs, edge functions, storage, and writes spanning several tables. Plain single-table
 * CRUD goes straight through the data objects (e.g. groupMembersDs.update(id, {...}),
 * notification.read = true; notification.save()).
 *
 * Each action refreshes exactly the data objects it affects, so pages update reactively.
 * Every action resolves to { data?, error } (error null on success) and never throws.
 */

const groupDs = getDataObjectById<any>(DO.group)!;
const groupMembersDs = getDataObjectById<any>(DO.groupMembers)!;
const seasonLeaderboardDs = getDataObjectById<any>(DO.seasonLeaderboard)!;
const myGameweekMatchesDs = getDataObjectById<any>(DO.myGameweekMatches)!;
const myProfileDs = getDataObjectById<any>(DO.myProfile)!;

type ActionResult<T = undefined> = { data?: T; error: any | null };

async function run<T>(fn: () => Promise<T>): Promise<ActionResult<T>> {
    try {
        return { data: await fn(), error: null };
    } catch (error) {
        console.error(error);
        return { error };
    }
}

function check<T extends { error: any }>(result: T): T {
    if (result.error) throw result.error;
    return result;
}

const currentUserId = () => {
    const id = userStore.user?.id;
    if (!id) throw new Error('User not authenticated');
    return id;
};

// #region Predictions

export interface PredictionInput {
    match_id: string;
    predicted_home_score: number;
    predicted_away_score: number;
}

/**
 * Saves the current user's predictions with the upsert_predictions RPC.
 *
 * Instead of reloading whole data objects (which would also throw away unsaved edits
 * for OTHER gameweeks, e.g. on the Predictions page), the submitted matches are
 * re-fetched in one request and applied to every data object that holds them, so
 * the same match stays in sync on the group, gameweek, predictions and home pages.
 */
export function submitPredictions(predictions: PredictionInput[]) {
    return run(async () => {
        check(await supabase.rpc('upsert_predictions', {
            p_user_id: currentUserId(),
            p_predictions: predictions,
            p_created_by_admin: false,
        }));

        const ids = predictions.map(p => p.match_id);
        const fields = myGameweekMatchesDs.fields.map((f: any) => String(f.name)).join(',');
        const { data: rows } = check(await supabase
            .from('my_gameweek_matches_view')
            .select(fields)
            .in('id', ids));

        for (const id of MATCH_DATA_OBJECTS) {
            const d = getDataObjectById<any>(id);
            for (const row of rows ?? []) {
                d?.getRecordById(row.id)?.applyServerUpdates(row);
            }
        }
    });
}

// #endregion

// #region Group membership

/** After membership changes: group (member_count, iAm*), leaderboards and my groups. */
async function refreshMembershipData(groupId: string) {
    await Promise.all([
        groupDs.currentRecord?.id === groupId ? groupDs.refreshRecordById(groupId) : Promise.resolve(),
        refreshScope(DO.seasonLeaderboard),
        refreshScope(DO.gameweekLeaderboard),
        refreshScope(DO.memberPredictionStatus),
        ensureUserGroups(currentUserId(), true),
    ]);
}

/** Join a group (or send a join request) as the current user. */
export function joinGroup(groupId: string, activeSeasonId: string | null, isRequesting: boolean) {
    return run(async () => {
        const userId = currentUserId();

        check(await supabase.from('group_members').insert({
            group_id: groupId,
            user_id: userId,
            is_admin: false,
            has_requested: isRequesting,
        }));

        if (!isRequesting) {
            check(await supabase.from('leaderboard').insert({
                user_id: userId,
                group_id: groupId,
                season_id: activeSeasonId,
            }));
        }

        // iAmMember / joinRequestSent and everything visible to members has changed.
        await Promise.all([
            ensureGroup(groupId, true),
            ensureActiveSeason(groupId, true),
            ensureActiveGameweek(groupId, true),
            ensureUserGroups(userId, true),
            refreshScope(DO.allGroups),
        ]);
    });
}

/** Leave a group, or cancel a join request, as the current user. */
export function leaveGroup(groupId: string, membershipId: string) {
    return run(async () => {
        check(await supabase.from('group_members').delete().eq('id', membershipId));
        // The group's data is no longer ours to show: reload it on the next visit.
        invalidateGroupScopes();
        await ensureUserGroups(currentUserId(), true);
    });
}

/** Admin: remove a member (or reject a join request). Fake users are deleted as well. */
export function removeMember(member: { id: string; user_id: string; is_fake?: boolean; group_id: string }) {
    return run(async () => {
        const ok = await groupMembersDs.delete(member.id);
        if (!ok) throw new Error('Failed to remove member');
        if (member.is_fake) {
            check(await supabase.from('users').delete().eq('id', member.user_id));
        }
        await refreshMembershipData(member.group_id);
    });
}

/** Admin: approve a join request (membership + leaderboard row for the active season). */
export function approveMember(member: { id: string; user_id: string; group_id: string }, activeSeasonId: string) {
    return run(async () => {
        const ok = await groupMembersDs.update(member.id, { has_requested: false });
        if (!ok) throw new Error('Failed to approve member');
        const row = await seasonLeaderboardDs.insert({
            user_id: member.user_id,
            group_id: member.group_id,
            season_id: activeSeasonId,
        }, false);
        if (!row) throw new Error('Failed to add member to leaderboard');
        await refreshMembershipData(member.group_id);
    });
}

/** Owner/admin: promote or demote a member. */
export function setMemberAdmin(member: { id: string }, isAdmin: boolean) {
    return run(async () => {
        const ok = await groupMembersDs.update(member.id, { is_admin: isAdmin });
        if (!ok) throw new Error('Failed to update admin status');
    });
}

/** Admin: create a fake user and add them to the group and its active season leaderboard. */
export function addFakeUser(groupId: string, username: string, seasonId: string, isAdmin = false) {
    return run(async () => {
        const { data: user } = check(await supabase.from('users')
            .insert({ username, is_fake: true }).select().single());
        check(await supabase.from('group_members')
            .insert({ group_id: groupId, user_id: user.id, is_admin: isAdmin }));
        check(await supabase.from('leaderboard')
            .insert({ user_id: user.id, group_id: groupId, season_id: seasonId }));
        await Promise.all([refreshScope(DO.groupMembers), refreshMembershipData(groupId)]);
        return user;
    });
}

/** Verifies a group PIN with the verify_group_pin RPC. */
export async function verifyGroupPin(groupId: string, pin: string): Promise<boolean> {
    const { data, error } = await supabase.rpc('verify_group_pin', { p_group_id: groupId, p_pin: pin });
    if (error) throw error;
    return data === true;
}

// #endregion

// #region Groups

export interface NewGroupInput {
    name: string;
    description?: string;
    exact_score_pts: number;
    correct_result_pts: number;
    incorrect_points: number;
    is_public: boolean;
    group_pin?: number | string | null;
    max_members: number;
}

/** Creates a group (+ its first season) with the create_group RPC, then uploads its icon. */
export function createGroup(group: NewGroupInput, season: { name?: string; start_date: any; end_date: any }, iconFile?: File | null) {
    return run(async () => {
        const { data: created } = check(await supabase.rpc('create_group', {
            p_name: group.name,
            p_admin_id: currentUserId(),
            p_description: group.description,
            p_exact_score_points: group.exact_score_pts,
            p_correct_result_points: group.correct_result_pts,
            p_incorrect_points: group.incorrect_points,
            p_is_public: group.is_public,
            p_group_pin: group.group_pin?.toString() ?? null,
            p_max_members: group.max_members,
            p_season_name: season.name || 'Season 1',
            p_season_start_date: season.start_date,
            p_season_end_date: season.end_date,
        }));

        if (iconFile) {
            const { error } = await uploadGroupIcon(iconFile, created.id);
            if (error) console.error('Failed to upload group icon:', error);
        }

        await Promise.all([ensureUserGroups(currentUserId(), true), refreshScope(DO.allGroups)]);
        return created;
    });
}

/** Deletes a group (owner), then reloads my groups. */
export function deleteGroup(groupId: string) {
    return run(async () => {
        const ok = await groupDs.delete(groupId);
        if (!ok) throw new Error('Failed to delete group');
        invalidateGroupScopes();
        await ensureUserGroups(currentUserId(), true);
    });
}

/** Uploads a group icon to the group-icons bucket and stores its public URL on the group. */
export function uploadGroupIcon(file: File, groupId: string) {
    return run(async () => {
        const fileExt = file.name.split('.').pop();
        const filePath = `group-${groupId}.${fileExt}`;

        check(await supabase.storage.from('group-icons').upload(filePath, file, {
            cacheControl: '3600',
            upsert: true,
        }));

        const { data } = supabase.storage.from('group-icons').getPublicUrl(filePath);
        check(await supabase.from('groups').update({ icon_url: data.publicUrl }).eq('id', groupId));
        return data.publicUrl;
    });
}

/** Removes a group's icon from storage and clears it on the group. */
export function deleteGroupIcon(groupId: string) {
    return run(async () => {
        const { data: files } = check(await supabase.storage
            .from('group-icons')
            .list('', { search: `group-${groupId}` }));

        const fileToDelete = files?.find((f: any) => f.name.startsWith(`group-${groupId}`));
        if (fileToDelete) {
            check(await supabase.storage.from('group-icons').remove([fileToDelete.name]));
        }
        check(await supabase.from('groups').update({ icon_url: null }).eq('id', groupId));
    });
}

// #endregion

// #region Notifications

export interface GroupNotificationInput {
    type: string;
    group_id?: string;
    template_data: any;
    priority: string;
    link?: string;
    expires_at?: Date | string | null;
    gameweek_id?: string;
}

/** Notifies every subscribed member of a group (notify_users RPC). */
export function notifyGroup(notification: GroupNotificationInput) {
    return run(async () => {
        check(await supabase.rpc('notify_users', {
            notif_type: notification.type,
            group_id: notification.group_id,
            template_data: notification.template_data,
            priority: notification.priority,
            link: notification.link,
            expires_at: notification.expires_at,
        }));
    });
}

/** Notifies the given (subscribed) users (notify_selected_users RPC). */
export function notifySelectedUsers(notification: GroupNotificationInput, userIds: string[]) {
    return run(async () => {
        check(await supabase.rpc('notify_selected_users', {
            notif_type: notification.type,
            group_id: notification.group_id,
            template_data: notification.template_data,
            user_ids: userIds,
            priority: notification.priority,
            link: notification.link,
            expires_at: notification.expires_at,
            p_gameweek_id: notification.gameweek_id,
        }));
    });
}

// #endregion

// #region Seasons

export interface SeasonInput {
    name: string;
    start_date: string | Date | null;
    end_date: string | Date | null;
    group_id: string;
    competition_id?: number | null;
    competition_season_id?: number | null;
}

/** After a season / gameweek structure change: reload the group's season data. */
async function refreshGroupContext(groupId: string) {
    await Promise.all([
        ensureGroup(groupId, true),
        ensureActiveSeason(groupId, true),
        ensureActiveGameweek(groupId, true),
        refreshScope(DO.season),
        refreshScope(DO.gameweek),
        refreshScope(DO.myActiveGameweeks),
        refreshScope(DO.myActiveMatches),
        refreshScope(DO.upcomingMatches),
        refreshScope(DO.myLeaderboards),
    ]);
}

/**
 * Creates a season; for competition seasons the generate-gameweek edge function then
 * creates its gameweeks. The group (active season) and its seasons are reloaded after.
 */
export function createSeason(season: SeasonInput) {
    return run(async () => {
        const { data: created } = check(await supabase.from('seasons').insert({
            name: season.name,
            start_date: season.start_date,
            end_date: season.end_date,
            group_id: season.group_id,
            competition_id: season.competition_id ?? null,
            competition_season_id: season.competition_season_id ?? null,
        }).select().single());

        if (created.competition_id && created.competition_season_id) {
            const { error } = await supabase.functions.invoke('generate-gameweek', {
                body: { season_id: created.id },
            });
            if (error) {
                console.log('error context:', await (error as any).context?.json?.());
                throw error;
            }
        }

        // A new season can change groups.active_season_id: reload the group context.
        await refreshGroupContext(season.group_id);
        return created;
    });
}

/** Ends a season with the end_season RPC. */
export function endSeason(seasonId: string, groupId: string) {
    return run(async () => {
        check(await supabase.rpc('end_season', { p_season_id: seasonId }));
        await refreshGroupContext(groupId);
    });
}

// #endregion

// #region Gameweeks & matches

export interface NewMatchInput {
    api_match_id?: number | null;
    home_team: string;
    away_team: string;
    match_time: string | Date;
    home_team_api_id?: number | null;
    away_team_api_id?: number | null;
    home_team_crest?: string | null;
    away_team_crest?: string | null;
    competition?: string | null;
    competition_emblem_url?: string | null;
}

/** Creates a gameweek with its matches and notifies the group (one RPC). */
export function createGameweek(groupId: string, weekNumber: number, deadline: string | Date, isActive: boolean, matches: any[]) {
    return run(async () => {
        const { data } = check(await supabase.rpc('create_gameweek_with_matches_and_notifications', {
            p_group_id: groupId,
            p_week_number: weekNumber,
            p_deadline: deadline,
            p_is_active: isActive,
            p_matches: matches,
        }));
        await refreshGroupContext(groupId);
        return data;
    });
}

/**
 * Updates a gameweek (e.g. is_active / is_locked / deadline). Toggling active or locked
 * affects the group's other gameweeks too, so the group's season data is reloaded.
 */
export function updateGameweek(gameweek: { id: string; group_id: string }, values: Record<string, unknown>) {
    return run(async () => {
        check(await supabase.from('gameweeks').update(values).eq('id', gameweek.id));
        await refreshGroupContext(gameweek.group_id);
    });
}

export function deleteGameweek(gameweek: { id: string; group_id: string }) {
    return run(async () => {
        check(await supabase.from('gameweeks').delete().eq('id', gameweek.id));
        await refreshGroupContext(gameweek.group_id);
    });
}

/** Admin: saves edited final scores of custom matches (records of myGameweekMatches). */
export function saveMatchScores(matches: Array<{ id: string; final_home_score: number | null; final_away_score: number | null }>) {
    return run(async () => {
        for (const match of matches) {
            const ok = await myGameweekMatchesDs.update(match.id, {
                final_home_score: match.final_home_score,
                final_away_score: match.final_away_score,
            }, true);
            if (!ok) throw new Error('Failed to save match score');
        }
        await Promise.all([refreshScope(DO.myGameweekMatches), refreshScope(DO.gameweekLeaderboard)]);
    });
}

/** Admin: deletes matches. */
export function deleteMatches(matchIds: string[]) {
    return run(async () => {
        if (!matchIds.length) return;
        check(await supabase.from('matches').delete().in('id', matchIds));
        await refreshScope(DO.myGameweekMatches);
    });
}

/** Makes sure a club exists for an API team (matches reference clubs.api_club_id). */
async function upsertClub(apiTeamId: number, name: string, crestUrl?: string | null) {
    const { data, error } = await supabase.from('clubs').select('id').eq('api_club_id', apiTeamId).maybeSingle();
    if (error) {
        console.error('Error checking club existence:', error);
        return;
    }
    if (!data) {
        const { error: insertError } = await supabase.from('clubs').insert({
            api_club_id: apiTeamId,
            name,
            crest_url: crestUrl,
        });
        if (insertError) console.error('Error inserting club:', insertError);
    }
}

/** Admin: adds matches to an existing gameweek. */
export function addMatches(gameweekId: string, matches: NewMatchInput[]) {
    return run(async () => {
        for (const match of matches) {
            if (match.api_match_id) {
                await upsertClub(match.home_team_api_id!, match.home_team, match.home_team_crest);
                await upsertClub(match.away_team_api_id!, match.away_team, match.away_team_crest);
            }
        }
        if (matches.length) {
            check(await supabase.from('matches').insert(matches.map(match => ({
                gameweek_id: gameweekId,
                api_match_id: match.api_match_id,
                home_team: match.home_team,
                away_team: match.away_team,
                match_time: match.match_time,
                home_team_api_id: match.home_team_api_id,
                away_team_api_id: match.away_team_api_id,
                competition: match.competition,
                competition_emblem_url: match.competition_emblem_url,
            }))));
        }
        await refreshScope(DO.myGameweekMatches);
    });
}

// #endregion

// #region Profile

/** Updates the signed-in user's profile (users table) and reloads it. */
export function updateProfile(values: Record<string, unknown>) {
    return run(async () => {
        const userId = currentUserId();
        const ok = await myProfileDs.update(userId, values);
        if (!ok) throw new Error('Failed to update profile');
    });
}

/** Sets (or clears) the favourite group. The profile view resolves its name and icon. */
export function setFavouriteGroup(groupId: string | null) {
    return updateProfile({ favourite_group_id: groupId });
}

/** Uploads a profile picture to the profile-pictures bucket and stores it on the profile. */
export function uploadDisplayPicture(file: File) {
    return run(async () => {
        const userId = currentUserId();
        const fileExt = file.name.split('.').pop();
        const filePath = `user-${userId}.${fileExt}`;

        check(await supabase.storage.from('profile-pictures').upload(filePath, file, {
            cacheControl: '3600',
            upsert: true,
        }));

        const { data } = supabase.storage.from('profile-pictures').getPublicUrl(filePath);
        const { error } = await updateProfile({ profile_picture_url: data.publicUrl });
        if (error) throw error;
        return data.publicUrl;
    });
}

/** Removes the profile picture from storage and clears it on the profile. */
export function removeDisplayPicture() {
    return run(async () => {
        const userId = currentUserId();
        const profileUrl: string | null = myProfileDs.currentRecord?.profile_picture_url;
        if (!profileUrl) throw new Error('No profile picture to remove');

        const fileName = profileUrl.split('/').pop();
        const filePath = `user-${userId}.${fileName?.split('.').pop()}`;
        check(await supabase.storage.from('profile-pictures').remove([filePath]));

        const { error } = await updateProfile({ profile_picture_url: null });
        if (error) throw error;
    });
}

// #endregion

// #region Gameweek notifications helpers

/** Template for the "predictions reminder" notification sent from the admin view. */
export function predictionsReminder(groupId: string, gameweek: { id: string; week_number: number; deadline: any }): GroupNotificationInput {
    return {
        group_id: groupId,
        template_data: {
            header: 'Predictions Reminder',
            content: `You have not submitted all predictions for gameweek <b>${gameweek.week_number}</b>.<br> The deadline is <b>${DateUtils.toFullDateTime(gameweek.deadline)}</b>. Go make your predictions now!`,
            link_text: 'View Gameweek'
        },
        type: 'predictions_reminder',
        priority: 'warning',
        link: `/gameweek/${gameweek.id}`,
        expires_at: gameweek.deadline,
        gameweek_id: gameweek.id,
    };
}

// #endregion
