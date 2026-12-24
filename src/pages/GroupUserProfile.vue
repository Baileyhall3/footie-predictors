<template>
    <LoadingScreen v-if="loading" />
    <div v-else class="flex flex-col h-full">
        <DoesNotExist v-if="!userExists" entity="user" />
        <template v-else>
            <GroupMobileHeader v-if="isMobileNav">
                <template #actions>
                    <GroupUserProfileActionItems :groupId="groupId" />
                </template>
            </GroupMobileHeader>
            <TabbedPage>
                <template #header>
                    <PageHeader>
                        <template #header>
                            <div v-if="user?.profile_picture_url" class="w-10 h-10 flex-shrink-0 flex items-center justify-center rounded-full overflow-hidden">
                                <img :src="user.profile_picture_url" alt="Profile Image" class="object-cover w-full h-full" />
                            </div>
                            <div v-else class="flex items-center justify-center flex-shrink-0 rounded-full w-10 h-10 text-white text-sm font-medium"
                                :style="{ backgroundColor: user?.bg_colour || '#ccc' }"
                            >
                                {{ user?.username.charAt(0).toUpperCase() }}
                            </div>
                            <div class="min-w-0">
                                <h2 class="text-2xl font-semibold truncate">{{ isMe ? 'You' : user?.username }}</h2>
                                <p class="text-sm text-gray-500">Member of {{ groupName }} since {{ DateUtils.toShortDate(user?.joined_at) }}</p>
                            </div>
                        </template>

                        <template #actionItems>
                            <GroupUserProfileActionItems :groupId="groupId" v-if="!isMobileNav" />
                        </template>

                        <template #details>
                            <p class="text-xs font-medium uppercase tracking-wide text-gray-500 mb-2">
                                {{ activeSeason?.name ?? 'Current season' }}
                            </p>
                            <div class="grid grid-cols-3 gap-2 md:gap-4">
                                <StatTile label="Position" :value="headerStats.position" :trend="headerStats.movement" />
                                <StatTile label="Score accuracy" :value="headerStats.accuracy" title="Correct scores as a percentage of correct results" />
                                <StatTile label="Gameweek wins" :value="headerStats.wins" />
                            </div>
                        </template>
                    </PageHeader>
                </template>
                <template #sticky>
                    <SeasonPicker :seasons="seasonOptions" v-model="pickedSeason" />
                </template>

                <Tabs v-if="isAllTime" key="all-time" v-model="allTimeTab">
                    <Tab header="Stats">
                        <LoadingContainer v-if="!statsLoaded" bgColor="none" />
                        <RoundedContainer v-else :headerText="`All-time in ${groupName}`">
                            <div v-if="allTime" class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                                <StatRow icon="📊" label="All-Time Rank" :value="`${ordinal(allTime.rank)} of ${allTime.rankedMembers}`" />
                                <StatRow icon="⚽" label="Total Points" :value="allTime.totalPoints" />
                                <StatRow icon="🔥" label="Avg. Points / Gameweek" :value="allTime.avgPoints" />
                                <StatRow icon="🏆" label="Seasons Won" :value="allTime.seasonsWon" />
                                <StatRow icon="🏅" label="Best Season Finish" :value="allTime.bestFinish ? ordinal(allTime.bestFinish) : '–'" />
                                <StatRow icon="📅" label="Seasons Played" :value="allTime.seasonsPlayed" />
                                <StatRow icon="🥇" label="Gameweek Wins" :value="allTime.gameweekWins" />
                                <StatRow icon="🎯" label="Correct Scores" :value="allTime.correctScores" />
                                <StatRow icon="✅" label="Correct Results" :value="allTime.correctResults" />
                                <StatRow icon="📈" label="Score Accuracy" :value="allTime.accuracy + '%'" />
                            </div>
                            <p v-else class="text-gray-500 py-2">No stats data available.</p>
                        </RoundedContainer>
                    </Tab>
                    <Tab header="Achievements">
                        <MemberAchievements :groupId="groupId" :userId="userId" />
                    </Tab>
                </Tabs>
                <Tabs v-else key="season" v-model="seasonTab">
                    <Tab header="Predictions">
                        <LoadingContainer v-if="seasonLoading" bgColor="none" />
                        <ScoreCard2
                            v-else-if="gameweekId"
                            :matches="userGameweekPredictions"
                            :header="gameweekHeader"
                            :headerLink="`/gameweek/${gameweekId}`"
                            :groupScoring="groupScoring"
                            :totalPoints="gameweekTotalPoints"
                            matchesClickable
                            locked
                            :gameweekId="predictionsLoaded ? gameweekId ?? undefined : undefined"
                        >
                            <template #filter>
                                <Lookup displayText="Showing: " :data="gameweekLkp" @item-selected="setCurrentGameweek" />
                            </template>
                            <template #empty>
                                <LoadingContainer v-if="!predictionsLoaded" bgColor="none" />
                                <p v-else class="text-gray-500 py-2">{{ user?.username }}'s predictions for this gameweek are not available.</p>
                            </template>
                        </ScoreCard2>
                        <RoundedContainer v-else>
                            <p class="text-gray-500 py-2">{{ user?.username }}'s predictions are not available yet.</p>
                        </RoundedContainer>
                    </Tab>
                    <Tab header="Performance">
                        <LoadingContainer v-if="seasonLoading" bgColor="none" />
                        <template v-else-if="groupLeaderboard && groupLeaderboard.length > 0">
                            <RoundedContainer headerText="Leaderboard">
                                <template #headerContent>
                                    <router-link 
                                    :to="`/group/${groupId}/leaderboards`" 
                                    class="text-sm text-blue-600 hover:underline"
                                    >
                                        View Full Leaderboard →
                                    </router-link>
                                </template>
                                    
                                <div v-if="groupLeaderboard && groupLeaderboard.length > 0">
                                    <LeaderboardCard 
                                        :leaderboard="groupLeaderboard"
                                        previewOnly
                                        :userId="userId"
                                    />
                                </div>
                            </RoundedContainer>
                            <RoundedContainer v-if="currentGameweek">
                                <div v-if="scores.length">
                                    <LeaderboardCard 
                                        :leaderboard="scores"
                                        includeHeader
                                        allowCollapse
                                        includeSearchBar
                                        :gameweekId="currentGameweek?.id"
                                        previewOnly
                                        :userId="userId"
                                    >
                                        <template #filter>
                                            <Lookup displayText="Showing: " :data="gameweekLkp" @item-selected="setCurrentGameweek" />
                                        </template>
                                        <template #header>
                                            <h3 class="text-xl font-semibold">                    
                                                <router-link 
                                                    :to="`/gameweek/${currentGameweek?.id}`" 
                                                    class="text-blue-600 hover:underline"
                                                >
                                                    {{ currentGameweek?.name }}
                                                </router-link>
                                            </h3>
                                        </template>
                                    </LeaderboardCard>
                                </div>
                                <p v-else class="text-gray-500 py-2">No leaderboard data available.</p>
                            </RoundedContainer>
                            <RoundedContainer headerText="History" v-if="positionHistory">
                                <LineChart 
                                    :lineData="positionHistory" 
                                    :xLabels="posXLabels"
                                    :options="{
                                        stepSize: 1,
                                        precision: 0,
                                        beginAtZero: true,
                                        reverse: true,
                                        minY: 1
                                    }" 
                                />
                            </RoundedContainer>
                        </template>
                        <p v-else class="text-gray-500 py-2">No leaderboard data available.</p>
                    </Tab>
                    <Tab header="Stats">
                        <LoadingContainer v-if="!statsLoaded" bgColor="none" />
                        <RoundedContainer v-else>
                            <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4" v-if="Object.keys(userStats).length > 0">
                                <StatRow icon="⚽" label="Total Points" :value="userStats?.total_points" />
                                <StatRow icon="🥇" label="Gameweek Wins" :value="userStats?.gameweek_wins" />
                                <StatRow icon="🔥" label="Avg. Points / Gameweek" :value="userStats?.avg_points_per_gameweek" />
                                <StatRow icon="🎯" label="Correct Scores" :value="userStats?.total_correct_scores" />
                                <StatRow icon="✅" label="Correct Results" :value="userStats?.total_correct_results" />
                                <StatRow icon="📈" label="Score Accuracy" :value="userStats?.correct_score_ratio_percent + '%'" />
                            </div>
                            <p v-else class="text-gray-500 py-2">
                                {{ isMe ? 'You have' : `${user?.username} has` }} no stats for this season.
                            </p>
                        </RoundedContainer>
                    </Tab>
                    <Tab header="Achievements">
                        <MemberAchievements :groupId="groupId" :userId="userId" />
                    </Tab>
                </Tabs>
            </TabbedPage>
        </template>
    </div>
</template>

<script lang="ts">
import { getDataObjectById } from 'supabase-dataobject-core';
import { DO } from '../api/dataObjectStore';

const groupDs = getDataObjectById<any>(DO.group)!;
const groupMembersDs = getDataObjectById<any>(DO.groupMembers)!;
const groupSeasonsDs = getDataObjectById<any>(DO.groupSeasons)!;
const seasonGameweeksDs = getDataObjectById<any>(DO.seasonGameweeks)!;
const seasonLeaderboardDs = getDataObjectById<any>(DO.seasonLeaderboard)!;
const historyLatestDs = getDataObjectById<any>(DO.leaderboardHistoryLatest)!;
const historyDs = getDataObjectById<any>(DO.leaderboardHistory)!;
const seasonStatsDs = getDataObjectById<any>(DO.seasonStats)!;
const predictionsDs = getDataObjectById<any>(DO.predictions)!;
const gameweekLeaderboardDs = getDataObjectById<any>(DO.gameweekLeaderboard)!;
</script>

<script setup lang="ts">
import { ref, computed, watch } from 'vue';
import { useRoute } from "vue-router";
import Tabs from "../components/UI/Tabs.vue";
import Tab from "../components/UI/Tab.vue";
import LoadingScreen from '../components/LoadingScreen.vue';
import LoadingContainer from '../components/LoadingContainer.vue';
import DoesNotExist from "../components/DoesNotExist.vue";
import PageHeader from '../components/PageHeader.vue';
import TabbedPage from '../components/layout/TabbedPage.vue';
import DateUtils from '../utils/dateUtils';
import RoundedContainer from '../components/UI/RoundedContainer.vue';
import ScoreCard2 from '../components/ScoreCard2.vue';
import { userStore } from "../store/userStore";
import StatRow from '../components/StatRow.vue';
import StatTile from '../components/UI/StatTile.vue';
import SeasonPicker from '../components/UI/SeasonPicker.vue';
import type { SeasonOption } from '../components/UI/SeasonPicker.vue';
import MemberAchievements from '../components/groupProfile/MemberAchievements.vue';
import Lookup from '../components/UI/Lookup.vue';
import type { LookupOption } from '../components/UI/Lookup.vue';
import LeaderboardCard from '../components/LeaderboardCard.vue';
import LineChart from '../components/LineChart.vue';
import GroupUserProfileActionItems from '../components/UI/actionItems/GroupUserProfile.vue';
import GroupMobileHeader from '../components/nav/GroupMobileHeader.vue';
import { useLayout } from '../shared';
import { ensureGroup, ensureScope, isScopeLoaded, scopeFor } from '../api/dataObjectStore';
import { historyChart, withMovement } from '../utils/leaderboard';
import { ALL_TIME, getAllTimeStats, hasWonSeason, ordinal, rankRows } from '../utils/groupStats';
import type { GroupScoring } from '../types';

const route = useRoute();
const { isMobileNav } = useLayout();

const groupId = computed(() => String(route.params.group_id || route.query.group_id || ''));
const userId = computed(() => String(route.params.user_id || route.query.user_id || ''));
/** A season id, ALL_TIME, or null for the group's active season. */
const selectedSeasonId = ref<string | null>(null);
const selectedGameweekId = ref<string | null>(null);

// #region Group & season
watch(groupId, (id) => {
    if (id) ensureGroup(id);
}, { immediate: true });
// Links from gameweek standings pass the season and gameweek to show.
watch([groupId, userId], () => {
    selectedSeasonId.value = route.query.season_id ? String(route.query.season_id) : null;
    selectedGameweekId.value = route.query.gameweek_id ? String(route.query.gameweek_id) : null;
}, { immediate: true });

const groupLoaded = computed(() =>
    isScopeLoaded(DO.group, scopeFor.group(groupId.value).key)
    && isScopeLoaded(DO.groupMembers, scopeFor.groupMembers(groupId.value).key)
    && isScopeLoaded(DO.groupSeasons, scopeFor.groupSeasons(groupId.value).key)
);
const activeSeasonId = computed<string | null>(() => (groupLoaded.value ? groupDs.currentRecord?.active_season_id : null) ?? null);
const isAllTime = computed(() => selectedSeasonId.value === ALL_TIME);
/** The season shown below the header; null when showing all-time. */
const seasonId = computed(() => isAllTime.value ? null : selectedSeasonId.value ?? activeSeasonId.value);

const seasons = computed(() => groupLoaded.value ? groupSeasonsDs.data : []);
const activeSeason = computed(() => seasons.value.find(x => x.id === activeSeasonId.value));
const seasonOptions = computed<SeasonOption[]>(() => [
    { id: ALL_TIME, name: 'All-time' },
    ...seasons.value.map(x => ({
        id: x.id,
        name: x.name,
        isCurrent: x.id === activeSeasonId.value,
        isWinner: hasWonSeason(x, userId.value),
    })),
]);
const pickedSeason = computed({
    get: () => isAllTime.value ? ALL_TIME : seasonId.value,
    set: (id) => {
        if (id === pickedSeason.value) return;
        // Stay on the same tab where both modes have it.
        if (id === ALL_TIME) allTimeTab.value = seasonTab.value === SEASON_TABS.achievements ? ALL_TIME_TABS.achievements : ALL_TIME_TABS.stats;
        else if (isAllTime.value) seasonTab.value = allTimeTab.value === ALL_TIME_TABS.achievements ? SEASON_TABS.achievements : SEASON_TABS.stats;
        selectedSeasonId.value = id;
        selectedGameweekId.value = null;
    },
});

// Tab positions, in template order.
const SEASON_TABS = { predictions: 0, performance: 1, stats: 2, achievements: 3 };
const ALL_TIME_TABS = { stats: 0, achievements: 1 };
const seasonTab = ref(SEASON_TABS.predictions);
const allTimeTab = ref(ALL_TIME_TABS.stats);

const groupScoring = computed<GroupScoring | undefined>(() => {
    const season = seasons.value.find(x => x.id === seasonId.value);
    return season
        ? {
            exact_score_points: season.exact_score_points,
            correct_result_points: season.correct_result_points,
            incorrect_points: season.incorrect_points,
        }
        : undefined;
});

const seasonScope = computed(() => groupLoaded.value && seasonId.value ? scopeFor.seasonData(groupId.value, seasonId.value) : null);
const historyScope = computed(() => seasonId.value ? scopeFor.leaderboardHistory(seasonId.value) : null);
// Every season's stats at once (one row per member per season): the header, the selected
// season and the all-time stats all come from it.
const statsScope = computed(() => scopeFor.stats(groupId.value));
const historyLatestScope = computed(() => scopeFor.leaderboardHistoryLatest(groupId.value));

watch(groupId, (id) => {
    if (!id) return;
    ensureScope(DO.seasonStats, statsScope.value);
    ensureScope(DO.leaderboardHistoryLatest, historyLatestScope.value);
}, { immediate: true });
watch([seasonScope, historyScope], () => {
    if (!seasonScope.value) return;
    ensureScope(DO.seasonLeaderboard, seasonScope.value);
    ensureScope(DO.seasonGameweeks, seasonScope.value);
    if (historyScope.value) ensureScope(DO.leaderboardHistory, historyScope.value);
}, { immediate: true });

const seasonDataLoaded = computed(() => !!seasonScope.value
    && isScopeLoaded(DO.seasonLeaderboard, seasonScope.value.key)
    && isScopeLoaded(DO.seasonGameweeks, seasonScope.value.key)
    && isScopeLoaded(DO.leaderboardHistoryLatest, historyLatestScope.value.key)
);

const statsLoaded = computed(() => isScopeLoaded(DO.seasonStats, statsScope.value.key));
const seasonLoading = computed(() => !!seasonScope.value && !seasonDataLoaded.value);
// Only the first load blanks the page; switching season just reloads the tab.
const loading = computed(() => !groupLoaded.value);
// #endregion

// #region User
const groupLeaderboard = computed(() => seasonDataLoaded.value
    ? withMovement(rankRows(seasonLeaderboardDs.data), historyLatestDs.data)
    : []
);
// From the members, not a leaderboard: someone who joined later isn't in older seasons.
const user = computed(() => groupLoaded.value
    ? groupMembersDs.data.find(x => x.user_id === userId.value && !x.has_requested)
    : undefined
);
const userExists = computed(() => !!user.value);
const isMe = computed(() => userId.value === userStore.user?.id);
const groupName = computed(() => groupDs.currentRecord?.name);

/** Stats of current members only, like the leaderboards. */
const groupStats = computed(() => {
    if (!groupLoaded.value || !statsLoaded.value) return [];
    const memberIds = new Set(groupMembersDs.data.map(x => x.user_id));
    return seasonStatsDs.data.filter(x => memberIds.has(x.user_id));
});
const userStats = computed(() =>
    groupStats.value.find(x => x.season_id === seasonId.value && x.user_id === userId.value) ?? {}
);
const allTime = computed(() => getAllTimeStats(groupStats.value, seasons.value, userId.value));

const headerStats = computed(() => {
    const history = isScopeLoaded(DO.leaderboardHistoryLatest, historyLatestScope.value.key) ? historyLatestDs.data : [];
    const standings = withMovement(rankRows(groupStats.value.filter(x => x.season_id === activeSeasonId.value)), history);
    const mine = standings.find(x => x.user_id === userId.value);
    // Before the first deadline everyone is level on 0 points: a position means nothing yet.
    if (!mine || !mine.total_gameweeks) return { position: '–', accuracy: '–', wins: '–' };
    return {
        position: ordinal(mine.position),
        outOf: `of ${standings.length}`,
        movement: mine.movement,
        accuracy: `${Math.round(mine.correct_score_ratio_percent)}%`,
        wins: mine.gameweek_wins ?? 0,
    };
});

const leaderboardHistory = computed(() =>
    historyScope.value && isScopeLoaded(DO.leaderboardHistory, historyScope.value.key) ? historyDs.data : []
);
const chart = computed(() => historyChart(leaderboardHistory.value));
const positionHistory = computed(() => chart.value.positionHistory.length ? chart.value.positionHistory : null);
const posXLabels = computed(() => chart.value.posXLabels);
// #endregion

// #region Gameweek
/** Only locked gameweeks: predictions of others are hidden until the deadline. */
const lockedGameweeks = computed(() => seasonDataLoaded.value
    ? seasonGameweeksDs.data.filter(x => x.is_locked).sort((a, b) => b.week_number - a.week_number)
    : []
);
const gameweekId = computed(() => lockedGameweeks.value.find(x => x.id === selectedGameweekId.value)?.id
    ?? lockedGameweeks.value.find(x => x.is_active)?.id
    ?? lockedGameweeks.value[0]?.id
    ?? null
);

const gameweekLkp = computed<LookupOption[]>(() => lockedGameweeks.value.map(x => ({
    id: x.id,
    name: `Gameweek ${x.week_number} ${x.is_active ? '(current)' : ''}`,
    selected: x.id === gameweekId.value,
})));
const currentGameweek = computed(() => gameweekLkp.value.find(x => x.id === gameweekId.value));

const gameweekHeader = computed(() => {
    const gameweek = lockedGameweeks.value.find(x => x.id === gameweekId.value);
    return gameweek ? `Gameweek ${gameweek.week_number}` : undefined;
});

function setCurrentGameweek(gameweek: LookupOption | null) {
    if (gameweek) selectedGameweekId.value = String(gameweek.id);
}

const gameweekScope = computed(() => gameweekId.value
    ? {
        predictions: scopeFor.userGameweekPredictions(userId.value, gameweekId.value),
        leaderboard: scopeFor.gameweekLeaderboard(gameweekId.value, seasonGameweeksDs.getRecordById(gameweekId.value)),
    }
    : null
);
watch(gameweekScope, (scope) => {
    if (!scope) return;
    ensureScope(DO.predictions, scope.predictions);
    ensureScope(DO.gameweekLeaderboard, scope.leaderboard);
}, { immediate: true });

const predictionsLoaded = computed(() => !!gameweekScope.value && isScopeLoaded(DO.predictions, gameweekScope.value.predictions.key));
const userGameweekPredictions = computed(() => predictionsLoaded.value ? predictionsDs.data : []);
const gameweekTotalPoints = computed(() => userGameweekPredictions.value[0]?.total_points);

const scores = computed(() => gameweekScope.value && isScopeLoaded(DO.gameweekLeaderboard, gameweekScope.value.leaderboard.key)
    ? gameweekLeaderboardDs.data.filter(x => x.gameweek_id === gameweekId.value)
    : []
);
// #endregion
</script>
