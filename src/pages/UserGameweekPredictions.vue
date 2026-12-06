<template>
    <LoadingScreen v-if="loading" />
    <NoAccess v-else-if="!gameweek?.is_locked" message="Gameweek is not locked yet." />
    <div class="container mx-auto py-8" v-else>
        <template v-if="predictions.length > 0">
            <ScoreCard2
                :matches="predictions"
                :header="`${user?.username}'s Gameweek ${gameweek?.week_number} Predictions`"
                :totalPoints="totalPoints"
                matchesClickable
            >
            </ScoreCard2>
        </template>
        <template v-if="predictions.length === 0 && user?.username">
            <div class="min-h-screen flex flex-col items-center bg-gray-100 text-center px-4">
                <h1 class="text-7xl font-extrabold text-gray-800 mb-4 animate-pulse">
                    😞
                </h1>                    
                <p class="text-xl text-gray-600 mb-6">
                    {{ user?.username }} has not made any predictions for gameweek {{ gameweek?.week_number }} yet.
                </p>
            </div>
        </template>
        <template v-if="predictions.length === 0 && !user?.username">
            <DoesNotExist entity="user's gameweek predictions" />
        </template>
    </div>
</template>

<script lang="ts">
import { getDataObjectById } from 'supabase-dataobject-core';
import { DO } from '../api/dataObjectStore';

const gameweekDs = getDataObjectById<any>(DO.gameweek)!;
const predictionsDs = getDataObjectById<any>(DO.predictions)!;
const gameweekLeaderboardDs = getDataObjectById<any>(DO.gameweekLeaderboard)!;
</script>

<script setup lang="ts">
import { computed, watch } from 'vue';
import { useRoute } from 'vue-router';
import LoadingScreen from '../components/LoadingScreen.vue';
import ScoreCard2 from '../components/ScoreCard2.vue';
import DoesNotExist from '../components/DoesNotExist.vue';
import NoAccess from '../components/NoAccess.vue';
import { ensureScope, findGameweek, isScopeLoaded, scopeFor } from '../api/dataObjectStore';

const route = useRoute();

const gameweekId = computed(() => String(route.params.gameweek_id || route.query.gameweek_id || ''));
const userId = computed(() => String(route.params.user_id || route.query.user_id || ''));

watch(gameweekId, id => { if (id) ensureScope(DO.gameweek, scopeFor.gameweek(id)); }, { immediate: true });

const gameweekLoaded = computed(() => isScopeLoaded(DO.gameweek, scopeFor.gameweek(gameweekId.value).key));
const gameweek = computed(() => gameweekLoaded.value ? gameweekDs.currentRecord : findGameweek(gameweekId.value));
const isLocked = computed(() => !!gameweek.value?.is_locked);

// Predictions of another user are only shown once the gameweek is locked. The user's
// name comes from the gameweek standings (a row per group member), so it is known
// even when they made no predictions.
const predictionsScope = computed(() => scopeFor.userGameweekPredictions(userId.value, gameweekId.value));
const standingsScope = computed(() => scopeFor.gameweekLeaderboard(gameweekId.value, gameweek.value));

watch([isLocked, predictionsScope, standingsScope], () => {
    if (!isLocked.value) return;
    ensureScope(DO.predictions, predictionsScope.value);
    ensureScope(DO.gameweekLeaderboard, standingsScope.value);
}, { immediate: true });

const predictionsLoaded = computed(() =>
    isScopeLoaded(DO.predictions, predictionsScope.value.key)
    && isScopeLoaded(DO.gameweekLeaderboard, standingsScope.value.key)
);

const loading = computed(() => !gameweekLoaded.value || (isLocked.value && !predictionsLoaded.value));

const predictions = computed(() => predictionsLoaded.value ? predictionsDs.data : []);
const totalPoints = computed(() => predictions.value[0]?.total_points);
const user = computed(() => predictionsLoaded.value
    ? gameweekLeaderboardDs.data.find(x => x.gameweek_id === gameweekId.value && x.user_id === userId.value)
    : undefined
);
</script>
