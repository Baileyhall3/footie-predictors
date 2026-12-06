<template>
    <LoadingContainer v-if="loading" bgColor="none" />
    <RoundedContainer headerText="Your Stats" v-else>
        <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4" v-if="Object.keys(userStats).length > 0">
            <StatRow icon="🔥" label="Avg. Points / Gameweek" :value="userStats.avg_points_per_gameweek" />
            <StatRow icon="🎯" label="Correct Scores" :value="userStats.total_correct_scores" />
            <StatRow icon="✅" label="Correct Results" :value="userStats.total_correct_results" />
            <StatRow icon="📈" label="Score Accuracy" :value="userStats.correct_score_ratio_percent + '%'" />
        </div>
        <p v-else class="text-gray-500 py-2">
            No stats data available. 
            <!-- <router-link :to="`/group/${props.groupId}/create-gameweek`" class="text-blue-600 hover:underline">
                Create a gameweek
            </router-link> 
            and start playing to see stats! -->
        </p>
    </RoundedContainer>
    <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-2 md:gap-8" v-if="groupOrSeasonStats.length > 0">
        <RoundedContainer>
            <Podium 
                :podiumData="bestAvgPoints" 
                header="Highest Points Per Gameweek" 
                icon="🔥" 
                displayField="avg_points_per_gameweek"
            />
        </RoundedContainer>
        <RoundedContainer>
            <Podium 
                :podiumData="mostGameweekWins" 
                header="Most Gameweek Wins" 
                icon="🥇" 
                displayField="gameweek_wins"
            />
        </RoundedContainer>
        <RoundedContainer>
            <Podium 
                :podiumData="bestCorrectScores" 
                header="Total Correct Scores" 
                icon="🎯" 
                displayField="total_correct_scores"
            />
        </RoundedContainer>
        <RoundedContainer>
            <Podium 
                :podiumData="bestScoreAccuracy" 
                header="Best Score Accuracy" 
                icon="📈" 
                displayField="correct_score_ratio_percent"
            />
        </RoundedContainer>
    </div>
</template>

<script lang="ts">
import { getDataObjectById } from 'supabase-dataobject-core';
import { DO } from '../api/dataObjectStore';

const statsDs = getDataObjectById<any>(DO.seasonStats)!;
</script>

<script setup lang="ts">
import RoundedContainer from '../components/UI/RoundedContainer.vue';
import StatRow from '../components/StatRow.vue';
import Podium from '../components/Podium.vue';
import { computed, watch } from 'vue';
import { userStore } from '../store/userStore';
import LoadingContainer from '../components/LoadingContainer.vue';
import { ensureScope, isScopeLoaded, scopeFor } from '../api/dataObjectStore';

export interface IProps {
    groupId: string;
    seasonId?: string;
}
const props = defineProps<IProps>();

const statsScope = computed(() => scopeFor.stats(props.groupId, props.seasonId));
watch(statsScope, scope => ensureScope(DO.seasonStats, scope), { immediate: true });

const loading = computed(() => !isScopeLoaded(DO.seasonStats, statsScope.value.key));
const groupOrSeasonStats = computed(() => loading.value ? [] : statsDs.data);

const userStats = computed(() =>
    groupOrSeasonStats.value.find(x => x.user_id === userStore.user?.id) ?? {}
);

const bestAvgPoints = computed(() => getTopOrBottomThree(groupOrSeasonStats.value, 'avg_points_per_gameweek'));
const bestScoreAccuracy = computed(() => getTopOrBottomThree(groupOrSeasonStats.value, 'correct_score_ratio_percent'));
const bestCorrectScores = computed(() => getTopOrBottomThree(groupOrSeasonStats.value, 'total_correct_scores'));
const mostGameweekWins = computed(() => getTopOrBottomThree(groupOrSeasonStats.value, 'gameweek_wins'));

function getTopOrBottomThree(array: any[], field: string, order = 'desc') {
    if (!Array.isArray(array) || array.length === 0) return [];

    const sorted = [...array].sort((a, b) => {
        const aVal = a[field] ?? -Infinity;
        const bVal = b[field] ?? -Infinity;

        if (order === 'asc') {
            return aVal - bVal;
        } else {
            return bVal - aVal;
        }
    });

    return sorted.slice(0, 3);
}

</script>
