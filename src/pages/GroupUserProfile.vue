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
            <PageHeader>
                <template #header>
                    <div v-if="user?.profile_picture_url" class="w-8 h-8 flex items-center justify-center rounded-full overflow-hidden">
                        <img :src="user.profile_picture_url" alt="Profile Image" class="object-cover w-full h-full" />
                    </div>
                    <div v-else class="flex items-center justify-center rounded-full w-8 h-8 text-white text-sm font-medium"
                        :style="{ backgroundColor: user?.bg_colour || '#ccc' }"
                    >
                        {{ user?.username.charAt(0).toUpperCase() }}
                    </div>
                    <h2 class="text-2xl font-semibold">{{ userId === userStore.user?.id ? 'You' : user?.username }}</h2>
                </template>

                <template #actionItems>
                    <GroupUserProfileActionItems :groupId="groupId" v-if="!isMobileNav" />
                </template>

                <template #details>
                    <p class="text-gray-500">Member of {{ groupName }} since {{ DateUtils.toShortDate(user?.joined_at) }}</p>
                    <div class="flex mt-4 items-end">
                        <Lookup 
                            displayText="Season: " 
                            :data="seasonLkp" 
                            :displayValue="currentSeason?.name"
                            bgColor="white" 
                            @item-selected="setCurrentSeason" 
                        />
                    </div>
                </template>
            </PageHeader>
            <!-- <RoundedContainer v-if="!currentGameweek" class="mx-auto text-center">
                <h2 class="text-xl font-semibold mb-2">No active gameweek</h2>
                <p class="text-gray-600 mb-6">Once an active gameweek has been set and {{ user?.username }}'s' predictions have been made, they will show here!</p>
            </RoundedContainer> -->
            <Tabs>
                <Tab header="Predictions">
                    <LoadingContainer v-if="gameweekScope && !predictionsLoaded" bgColor="none" />
                    <ScoreCard2
                        v-else-if="userGameweekPredictions && userGameweekPredictions.length > 0"
                        :matches="userGameweekPredictions"
                        :header="currentGameweek?.name"
                        :totalPoints="gameweekTotalPoints"
                        matchesClickable
                    >
                        <template #filter>
                            <Lookup displayText="Showing: " :data="gameweekLkp" @item-selected="setCurrentGameweek" />
                        </template>
                    </ScoreCard2>
                    <RoundedContainer v-else>
                        <p class="text-gray-500 py-2">{{ user?.username }}'s predictions for the current gameweek are not available yet.</p>
                    </RoundedContainer>
                </Tab>
                <Tab header="Performance">
                    <template v-if="groupLeaderboard && groupLeaderboard.length > 0">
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
                                    headerText="All-Time"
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
                    <RoundedContainer>
                        <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4" v-if="Object.keys(userStats).length > 0">
                            <StatRow icon="🥇" label="Gameweek Wins" :value="userStats?.gameweek_wins" />
                            <StatRow icon="🔥" label="Avg. Points / Gameweek" :value="userStats?.avg_points_per_gameweek" />
                            <StatRow icon="🎯" label="Correct Scores" :value="userStats?.total_correct_scores" />
                            <StatRow icon="✅" label="Correct Results" :value="userStats?.total_correct_results" />
                            <StatRow icon="📈" label="Score Accuracy" :value="userStats?.correct_score_ratio_percent + '%'" />
                        </div>
                        <p v-else class="text-gray-500 py-2">
                            No stats data available. 
                        </p>
                    </RoundedContainer>
                </Tab>
            </Tabs>
        </template>
    </div>
</template>

<script lang="ts">
import { getDataObjectById } from 'supabase-dataobject-core';
import { DO } from '../api/dataObjectStore';

const groupDs = getDataObjectById<any>(DO.group)!;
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
import DateUtils from '../utils/dateUtils';
import RoundedContainer from '../components/UI/RoundedContainer.vue';
import ScoreCard2 from '../components/ScoreCard2.vue';
import { userStore } from "../store/userStore";
import StatRow from '../components/StatRow.vue';
import Lookup from '../components/UI/Lookup.vue';
import type { LookupOption } from '../components/UI/Lookup.vue';
import LeaderboardCard from '../components/LeaderboardCard.vue';
import LineChart from '../components/LineChart.vue';
import GroupUserProfileActionItems from '../components/UI/actionItems/GroupUserProfile.vue';
import GroupMobileHeader from '../components/nav/GroupMobileHeader.vue';
import { useLayout } from '../shared';
import { ensureGroup, ensureScope, isScopeLoaded, scopeFor } from '../api/dataObjectStore';
import { historyChart, withMovement } from '../utils/leaderboard';

const route = useRoute();
const { isMobileNav } = useLayout();

const groupId = computed(() => String(route.params.group_id || route.query.group_id || ''));
const userId = computed(() => String(route.params.user_id || route.query.user_id || ''));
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
    && isScopeLoaded(DO.groupSeasons, scopeFor.groupSeasons(groupId.value).key)
);
const seasonId = computed(() => selectedSeasonId.value
    ?? (groupLoaded.value ? groupDs.currentRecord?.active_season_id : null)
    ?? null
);

const seasonLkp = computed<LookupOption[]>(() => (groupLoaded.value ? groupSeasonsDs.data : []).map(x => ({
    id: x.id,
    name: `${x.name} ${x.is_active ? '(current)' : ''}`,
    selected: x.id === seasonId.value,
})));
const currentSeason = computed(() => seasonLkp.value.find(x => x.id === seasonId.value));

function setCurrentSeason(season: LookupOption | null) {
    if (!season) return;
    selectedSeasonId.value = String(season.id);
    selectedGameweekId.value = null;
}

const seasonScope = computed(() => groupLoaded.value && seasonId.value ? scopeFor.seasonData(groupId.value, seasonId.value) : null);
const historyScope = computed(() => seasonId.value ? scopeFor.leaderboardHistory(seasonId.value) : null);
const statsScope = computed(() => seasonId.value ? scopeFor.stats(groupId.value, seasonId.value) : null);
const historyLatestScope = computed(() => scopeFor.leaderboardHistoryLatest(groupId.value));

watch([seasonScope, historyScope, statsScope], () => {
    if (!seasonScope.value) return;
    ensureScope(DO.seasonLeaderboard, seasonScope.value);
    ensureScope(DO.seasonGameweeks, seasonScope.value);
    ensureScope(DO.leaderboardHistoryLatest, historyLatestScope.value);
    if (historyScope.value) ensureScope(DO.leaderboardHistory, historyScope.value);
    if (statsScope.value) ensureScope(DO.seasonStats, statsScope.value);
}, { immediate: true });

const seasonDataLoaded = computed(() => !!seasonScope.value
    && isScopeLoaded(DO.seasonLeaderboard, seasonScope.value.key)
    && isScopeLoaded(DO.seasonGameweeks, seasonScope.value.key)
    && isScopeLoaded(DO.leaderboardHistoryLatest, historyLatestScope.value.key)
);

const loading = computed(() => !groupLoaded.value || (!!seasonScope.value && !seasonDataLoaded.value));
// #endregion

// #region User
const groupLeaderboard = computed(() => seasonDataLoaded.value
    ? withMovement(seasonLeaderboardDs.data, historyLatestDs.data)
    : []
);
const user = computed(() => groupLeaderboard.value.find(x => x.user_id === userId.value));
const userExists = computed(() => !groupLeaderboard.value.length || !!user.value);
const groupName = computed(() => user.value?.group_name);

const userStats = computed(() => statsScope.value && isScopeLoaded(DO.seasonStats, statsScope.value.key)
    ? seasonStatsDs.data.find(x => x.user_id === userId.value) ?? {}
    : {}
);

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
