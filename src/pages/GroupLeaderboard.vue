<template>
    <LoadingContainer v-if="loading" bgColor="none" />
    <template v-else>
        <RoundedContainer :headerText="props.leaderboardTitle">
            <template #headerContent>
                <router-link 
                :to="`/group/${$props.groupId}/leaderboards`" 
                class="text-sm text-blue-600 hover:underline"
                >
                    Full Leaderboard →
                </router-link>
            </template>
    
            <p v-if="leaderboardLastUpdated" class="text-gray-500">Last Updated: {{ DateUtils.toDateTime(leaderboardLastUpdated) }}</p>
    
            <div v-if="leaderboard.length > 0">
                <LeaderboardCard 
                    :leaderboard="leaderboard"
                    previewOnly
                    :gameweekId="props.activeGameweekId"
                    includeUserPredictionLink
                    :winnerId="props.winnerId"
                />
            </div>
            <p v-if="leaderboard.length === 0" class="text-gray-500 py-2">No leaderboard data available.</p>
        </RoundedContainer>
        <RoundedContainer headerText="History" v-if="!props.hideHistoryChart && leaderboardHistory.length > 0">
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
</template>

<script lang="ts">
import { getDataObjectById } from 'supabase-dataobject-core';
import { DO } from '../api/dataObjectStore';

const seasonLeaderboardDs = getDataObjectById<any>(DO.seasonLeaderboard)!;
const historyLatestDs = getDataObjectById<any>(DO.leaderboardHistoryLatest)!;
const historyDs = getDataObjectById<any>(DO.leaderboardHistory)!;
</script>

<script setup lang="ts">
import RoundedContainer from '../components/UI/RoundedContainer.vue';
import DateUtils from '../utils/dateUtils';
import LineChart from '../components/LineChart.vue';
import { computed, watch } from 'vue';
import LeaderboardCard from '../components/LeaderboardCard.vue';
import LoadingContainer from '../components/LoadingContainer.vue';
import { ensureScope, isScopeLoaded, scopeFor } from '../api/dataObjectStore';
import { historyChart, withMovement } from '../utils/leaderboard';

const props = withDefaults(defineProps<{
    groupId: string, 
    activeGameweekId?: string, 
    seasonId?: string, 
    winnerId?: string;
    hideHistoryChart?: boolean;
    leaderboardTitle?: string;
}>(), {
    hideHistoryChart: false,
    leaderboardTitle: 'This Season'
});

// Scopes resolve to the same keys the group page already loaded for the active
// season, so on the group page this component costs no extra requests.
const leaderboardScope = computed(() => scopeFor.seasonData(props.groupId, props.seasonId));
const historyLatestScope = computed(() => scopeFor.leaderboardHistoryLatest(props.groupId));
const historyScope = computed(() => props.seasonId ? scopeFor.leaderboardHistory(props.seasonId) : null);

watch([leaderboardScope, historyLatestScope, historyScope, () => props.hideHistoryChart], () => {
    ensureScope(DO.seasonLeaderboard, leaderboardScope.value);
    ensureScope(DO.leaderboardHistoryLatest, historyLatestScope.value);
    // The history chart is only loaded where it is shown.
    if (!props.hideHistoryChart && historyScope.value) {
        ensureScope(DO.leaderboardHistory, historyScope.value);
    }
}, { immediate: true });

const loading = computed(() =>
    !isScopeLoaded(DO.seasonLeaderboard, leaderboardScope.value.key)
    || !isScopeLoaded(DO.leaderboardHistoryLatest, historyLatestScope.value.key)
);

const leaderboard = computed(() => loading.value
    ? []
    : withMovement(seasonLeaderboardDs.data, historyLatestDs.data)
);

const leaderboardLastUpdated = computed(() => {
    const lastUpdated = leaderboard.value[0]?.leaderboard_last_updated;
    return lastUpdated ? new Date(lastUpdated) : null;
});

const leaderboardHistory = computed(() =>
    historyScope.value && isScopeLoaded(DO.leaderboardHistory, historyScope.value.key) ? historyDs.data : []
);

const chart = computed(() => historyChart(leaderboardHistory.value));
const positionHistory = computed(() => chart.value.positionHistory);
const posXLabels = computed(() => chart.value.posXLabels);
</script>
