<template>
    <LoadingScreen v-if="loading" />
    <template v-else>
        <DoesNotExist v-if="!group" entity="group" />
        <NoAccess v-else-if="notInGroup" message="You are not a member of this group." />
        <div class="h-full flex flex-col min-h-0" v-else>
            <GroupMobileHeader v-if="isMobileNav">
                <template #actions>
                    <GroupLeaderboardActionItems :groupId="groupId" />
                </template>
            </GroupMobileHeader>
            <PageHeader>
                <template #header>
                    <!-- <h2 class="text-2xl font-semibold">{{ group?.name }} Leaderboards</h2> -->
                    <img 
                        :src="group?.icon_url ?? '/images/green-football-md.png'" 
                        class="w-10 h-10 flex-shrink-0" 
                        alt="Group Logo"
                    />
                    <div class="min-w-0 max-w-full">
                        <router-link :to="`/group/${group?.id}`" class="hover:underline">
                            <h2 class="text-2xl font-bold truncate">
                                {{ group?.name }}
                            </h2>
                        </router-link> 
                        <h6 class="text-gray-500">Leaderboards</h6>
                    </div>
                </template>

                <template #actionItems>
                    <GroupLeaderboardActionItems :groupId="groupId" v-if="!isMobileNav" />
                </template>

                <template #details>
                    <!-- <p class="text-gray-500">{{ currentLeader }}</p> -->
                    <div class="flex items-end">
                        <Lookup 
                            displayText="Season: " 
                            :data="seasonLkp" 
                            @item-selected="setCurrentSeason" 
                            bgColor="white" 
                            :displayValue="currentSeason?.name"
                        />
                        <!-- {{ currentSeason?.name }} -->
                    </div>
                </template>
            </PageHeader>
            <Tabs>
                <Tab header="Season">
                    <DataGrid 
                        ref="leaderboardGridRef"
                        :data="leaderboard" 
                        hideVerticalLines 
                        headerBgColor="rgb(22 163 74 /1)"
                        :hideFilterRow="hideGridFilterRow"
                        :exportOptions="{
                            sheetTitle: 'Leaderboard',
                            workBookTitle: `${group?.name}_${currentSeason?.name}_leaderboard`
                        }"
                        disableActiveCell
                    >
                        <template #cardHeader>
                            <div class="items-center flex py-6 ms-2">
                                <router-link 
                                    :to="`/season/${currentSeason?.id}`" 
                                    class="hover:underline"
                                >
                                    <h3 class="text-xl font-semibold">{{ currentSeason?.name }}</h3>
                                </router-link>
                                <button type="button" @click="hideGridFilterRow = !hideGridFilterRow">
                                    <FunnelIcon v-if="!hideGridFilterRow" class="size-5 ms-2" />
                                    <FunnelIconOutline v-else class="size-5 ms-2"  />
                                </button>
                            </div>
                        </template>
                        <template #columns="{ row }">
                            <GridCol field="position" colName="Pos" width="40px" disableFilter alignContent="center">
                                <template #display="{ row }">
                                    <span class="font-medium w-6 text-center">{{ row.position }}.</span>
                                </template>
                            </GridCol>
                            <GridCol field="username" colName="Username" width="200px">
                                <template #display="{ row }">
                                    <UsernameDisplay :user="row" :currentUserId="userStore.user?.id" />
                                </template>
                            </GridCol>
                            <GridCol field="total_points" colName="Pts" width="60px" colTitle="Total Points" sortable type="number">
                                <template #display="{ row }">
                                    <span class="text-green-600 font-semibold">{{ row.total_points }}</span>
                                </template>
                            </GridCol>
                            <GridCol field="total_correct_scores" colName="CS"  width="60px" colTitle="Correct Scores" sortable />
                            <GridCol field="total_correct_results" colName="CR"  width="60px" colTitle="Correct Results" sortable />
                            <GridCol field="gameweek_wins" colName="W"  width="60px" colTitle="Gameweek Wins" sortable />
                        </template>
                    </DataGrid>
                </Tab>
                <Tab header="Gameweeks">
                    <DataGrid 
                        ref="gwLeaderboardGridRef"
                        :data="scores" 
                        hideVerticalLines 
                        headerBgColor="rgb(22 163 74 /1)"
                        :hideFilterRow="!isFilteringGw"
                        :exportOptions="{
                            sheetTitle: 'Gameweek Leaderboard',
                            workBookTitle: `gameweek${currentGameweek?.name}_leaderboard`
                        }"
                        disableActiveCell
                    >
                        <template #cardHeader>
                            <div class="items-center flex py-6 ms-2">
                                <Lookup 
                                    displayText="Showing: " 
                                    :data="gameweekLkp" 
                                    @item-selected="setCurrentGameweek" 
                                />
                                <h3 class="text-xl font-semibold">                    
                                    <router-link 
                                        :to="`/gameweek/${currentGameweek?.id}`" 
                                        class="text-blue-600 hover:underline"
                                    >
                                        {{ currentGameweek?.name }}
                                    </router-link>
                                </h3>
                                <FilterButton :filterActive="isFilteringGw" @onFilter="isFilteringGw = $event" />
                            </div>
                        </template>
                        <template #columns="{ row }">
                            <GridCol field="position" colName="Pos" width="40px" disableFilter alignContent="center">
                                <template #display="{ row }">
                                    <span class="font-medium w-6 text-center">{{ row.position }}.</span>
                                </template>
                            </GridCol>
                            <GridCol field="username" colName="Username" width="200px">
                                <template #display="{ row }">
                                    <UsernameDisplay 
                                        :user="row" 
                                        :currentUserId="userStore.user?.id" 
                                        includeUserPredictionLink
                                        :gameweekId="currentGameweek?.id"
                                    />
                                </template>
                            </GridCol>
                            <GridCol field="total_points" colName="Pts"  width="60px" colTitle="Total Points" sortable type="number">
                                <template #display="{ row }">
                                    <span class="text-green-600 font-semibold">{{ row.total_points }}</span>
                                </template>
                            </GridCol>
                            <GridCol field="total_correct_scores" colName="CS"  width="60px" colTitle="Correct Scores" sortable>
                                <template #display="{ row }">
                                    {{ row.total_correct_scores ?? 0 }}
                                </template>
                            </GridCol>
                        </template>
                    </DataGrid>
                </Tab>
                <Tab header="History">
                    <RoundedContainer>
                        <template #header>
                            <h3 class="text-xl font-semibold">Leaderboard History</h3>
                        </template>
                        <Tabs v-if="leaderboardHistory.length > 0">
                            <Tab header="History">
                                <div class="divide-y divide-gray-200">
                                    <div v-for="record in userLeaderboardHistory" :key="record.id" class="py-3 flex justify-between items-center">
                                        <div>
                                            <div class="font-medium text-center">
                                                <router-link 
                                                    :to="`/gameweek/${record.gameweek_id}`" 
                                                    class="text-blue-600 hover:underline"
                                                >
                                                    Gameweek {{ record.gameweek }}
                                                </router-link>
                                            </div>
                                            <div class="text-sm text-gray-500">Position: {{ record.position }}</div>
                                        </div>
                                        <div class="text-right">
                                            <div class="font-semibold text-green-600">{{ record.total_points }} pts</div>
                                            <div class="text-xs text-gray-500">
                                                {{ record.total_correct_scores }} exact scores
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            </Tab>
                            <Tab header="Position Chart">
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
                            </Tab>
                        </Tabs>
                        <p v-else class="text-gray-500 py-2">No leaderboard history available.</p>
                    </RoundedContainer>
                </Tab>
            </Tabs>
        </div>
    </template>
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
const gameweekLeaderboardDs = getDataObjectById<any>(DO.gameweekLeaderboard)!;
</script>

<script setup lang="ts">
import { ref, computed, watch } from 'vue';
import { useRoute } from 'vue-router';
import LoadingScreen from "../components/LoadingScreen.vue";
import "vue3-toastify/dist/index.css";
import NoAccess from '../components/NoAccess.vue';
import DoesNotExist from '../components/DoesNotExist.vue';
import { userStore } from '../store/userStore';
import Lookup from '../components/UI/Lookup.vue';
import type { LookupOption } from '../components/UI/Lookup.vue';
import LineChart from '../components/LineChart.vue';
import Tabs from '../components/UI/Tabs.vue';
import Tab from '../components/UI/Tab.vue';
import PageHeader from '../components/PageHeader.vue';
import RoundedContainer from '../components/UI/RoundedContainer.vue';
import DataGrid from '../components/UI/grid/DataGrid.vue';
import GridCol from '../components/UI/grid/GridCol.vue';
import UsernameDisplay from '../components/UI/UsernameDisplay.vue';
import { FunnelIcon } from '@heroicons/vue/24/solid';
import { FunnelIcon as FunnelIconOutline } from '@heroicons/vue/24/outline';
import FilterButton from '../components/UI/FilterButton.vue';
import GroupLeaderboardActionItems from '../components/UI/actionItems/GroupLeaderboard.vue';
import GroupMobileHeader from "../components/nav/GroupMobileHeader.vue";
import { useLayout } from "../shared";
import { ensureGroup, ensureScope, isScopeLoaded, scopeFor } from '../api/dataObjectStore';
import { historyChart, withMovement } from '../utils/leaderboard';

const route = useRoute();
const { isMobileNav } = useLayout();

const hideGridFilterRow = ref<boolean>(true);
const leaderboardGridRef = ref();
const isFilteringGw = ref<boolean>(false);

const groupId = computed(() => String(route.params.id || route.query.id || ''));
const selectedSeasonId = ref<string | null>(null);
const selectedGameweekId = ref<string | null>(null);

// #region Group
watch(groupId, (id) => {
    selectedSeasonId.value = null;
    selectedGameweekId.value = null;
    if (id) ensureGroup(id);
}, { immediate: true });

const groupLoaded = computed(() =>
    isScopeLoaded(DO.group, scopeFor.group(groupId.value).key)
    && isScopeLoaded(DO.groupSeasons, scopeFor.groupSeasons(groupId.value).key)
);
const group = computed(() => groupLoaded.value ? groupDs.currentRecord : undefined);
const notInGroup = computed(() => !!group.value && !group.value.iAmMember);
// #endregion

// #region Season
const seasonId = computed(() => selectedSeasonId.value ?? group.value?.active_season_id ?? null);

const seasonLkp = computed<LookupOption[]>(() => (groupLoaded.value ? groupSeasonsDs.data : []).map(x => ({
    id: x.id,
    name: `${x.name} ${x.is_active ? '(current)' : ''}`,
    selected: x.id === seasonId.value,
})));
const currentSeason = computed(() => seasonLkp.value.find(x => x.id === seasonId.value));

const seasonScope = computed(() => group.value && seasonId.value ? scopeFor.seasonData(groupId.value, seasonId.value) : null);
const historyScope = computed(() => seasonId.value ? scopeFor.leaderboardHistory(seasonId.value) : null);
const historyLatestScope = computed(() => scopeFor.leaderboardHistoryLatest(groupId.value));

watch([seasonScope, historyScope], () => {
    if (!seasonScope.value || !group.value?.iAmMember) return;
    ensureScope(DO.seasonLeaderboard, seasonScope.value);
    ensureScope(DO.seasonGameweeks, seasonScope.value);
    ensureScope(DO.leaderboardHistoryLatest, historyLatestScope.value);
    if (historyScope.value) ensureScope(DO.leaderboardHistory, historyScope.value);
}, { immediate: true });

const seasonDataLoaded = computed(() => !!seasonScope.value
    && isScopeLoaded(DO.seasonLeaderboard, seasonScope.value.key)
    && isScopeLoaded(DO.seasonGameweeks, seasonScope.value.key)
    && isScopeLoaded(DO.leaderboardHistoryLatest, historyLatestScope.value.key)
);

function setCurrentSeason(season: LookupOption | null) {
    if (!season) return;
    selectedSeasonId.value = String(season.id);
    selectedGameweekId.value = null;
}

const leaderboard = computed(() => seasonDataLoaded.value
    ? withMovement(seasonLeaderboardDs.data, historyLatestDs.data)
    : []
);

const leaderboardHistory = computed(() =>
    historyScope.value && isScopeLoaded(DO.leaderboardHistory, historyScope.value.key) ? historyDs.data : []
);
const userLeaderboardHistory = computed(() => leaderboardHistory.value
    .filter(x => x.user_id === userStore.user?.id)
    .sort((a, b) => b.gameweek - a.gameweek)
);
const chart = computed(() => historyChart(leaderboardHistory.value));
const positionHistory = computed(() => chart.value.positionHistory);
const posXLabels = computed(() => chart.value.posXLabels);
// #endregion

// #region Gameweek
const gameweeks = computed(() => seasonDataLoaded.value ? seasonGameweeksDs.data : []);
const gameweekId = computed(() => selectedGameweekId.value
    ?? gameweeks.value.find(x => x.is_active)?.id
    ?? gameweeks.value[gameweeks.value.length - 1]?.id
    ?? null
);

const gameweekLkp = computed<LookupOption[]>(() => gameweeks.value.map(x => ({
    id: x.id,
    name: `Gameweek ${x.week_number} ${x.is_active ? '(current)' : ''}`,
    selected: x.id === gameweekId.value,
})));
const currentGameweek = computed(() => gameweekLkp.value.find(x => x.id === gameweekId.value));

const gameweekScope = computed(() => gameweekId.value
    ? scopeFor.gameweekLeaderboard(gameweekId.value, seasonGameweeksDs.getRecordById(gameweekId.value))
    : null
);
watch(gameweekScope, scope => { if (scope) ensureScope(DO.gameweekLeaderboard, scope); }, { immediate: true });

function setCurrentGameweek(gameweek: LookupOption | null) {
    if (gameweek) selectedGameweekId.value = String(gameweek.id);
}

const scores = computed(() => gameweekScope.value && isScopeLoaded(DO.gameweekLeaderboard, gameweekScope.value.key)
    ? gameweekLeaderboardDs.data.filter(x => x.gameweek_id === gameweekId.value)
    : []
);
// #endregion

const loading = computed(() => !groupLoaded.value || (!!group.value?.iAmMember && !seasonDataLoaded.value));
</script>
