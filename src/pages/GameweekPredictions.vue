<template>
    <LoadingScreen v-if="loading" />
    <NoAccess v-else-if="!gameweekIsLocked" message="Gameweek is not locked yet." /> <!-- Add check to see if user is admin too? -->
    <div class="h-full flex flex-col min-h-0" v-else>
        <GroupMobileHeader v-if="isMobileNav" />
        <PageHeader>
            <template #details>
                <div class="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
                    <h2 class="text-2xl font-semibold">Gameweek {{ gameweek?.week_number }} Predictions</h2>
                    <SearchBar2 v-model="searchQuery" placeholder="Search for user..." />
                </div>
            </template>
        </PageHeader>
        
        <div class="flex-1 overflow-y-auto pt-8">
            <!-- Matches List -->
            <RoundedContainer>
                <MatchesCard 
                    :matches="matches"
                    allowCollapse
                    header="Match Results"
                    matchesClickable
                />
            </RoundedContainer>
    
            <!-- Predictions Section -->
            <RoundedContainer v-for="user in displayedUsers" :key="user.user_id">
                <PredictionsCard 
                    :matches="user.matches"
                    :locked="true"
                    :includeSubmitBtn="false"
                    :defaultMissingToZero="false"
                    :totalPoints="user.total_points"
                    :header="`${user.username}'s Predictions`"
                    allowCollapse
                    matchesClickable
                    :group-scoring="groupScoring"
                />
            </RoundedContainer>
    
            <!-- Observer div to trigger lazy loading -->
            <div ref="loadMoreTrigger" class="h-10"></div>
        </div>
    </div>
</template>

<script lang="ts">
import { getDataObjectById } from 'supabase-dataobject-core';
import { DO } from '../api/dataObjectStore';

const gameweekDs = getDataObjectById<any>(DO.gameweek)!;
const groupDs = getDataObjectById<any>(DO.group)!;
const myGameweekMatchesDs = getDataObjectById<any>(DO.myGameweekMatches)!;
const predictionsDs = getDataObjectById<any>(DO.predictions)!;
const gameweekLeaderboardDs = getDataObjectById<any>(DO.gameweekLeaderboard)!;
</script>

<script setup lang="ts">
import { ref, computed, watch, onBeforeUnmount } from 'vue';
import { useRoute } from 'vue-router';
import LoadingScreen from "../components/LoadingScreen.vue";
import MatchesCard from '../components/MatchesCard.vue';
import PredictionsCard from '../components/PredictionsCard.vue';
import NoAccess from '../components/NoAccess.vue';
import type { GroupScoring } from '../types';
import { SearchBar2 } from '../components/UI/input';
import { RoundedContainer } from "../components/UI";
import GroupMobileHeader from '../components/nav/GroupMobileHeader.vue';
import PageHeader from '../components/PageHeader.vue';
import { useLayout } from '../shared.ts';
import { ensureGroup, ensureScope, findGameweek, isScopeLoaded, scopeFor } from '../api/dataObjectStore';
import type { Scope } from '../api/dataObjectStore';

const route = useRoute();
const { isMobileNav } = useLayout();

const displayedUsersCount = ref(25); // Initial users to display
const loadMoreTrigger = ref<HTMLElement | null>(null); // Observer target
const searchQuery = ref<string>('');

const gameweekId = computed(() => String(route.params.id || route.query.id || ''));

// #region Loading
// Gameweek, matches, everyone's predictions and the standings are requested together.
const matchesScope = ref<Scope>();
const leaderboardScope = ref<Scope>();
const predictionsScope = computed(() => scopeFor.gameweekPredictions(gameweekId.value));

watch(gameweekId, (id) => {
    if (!id) return;
    const known = findGameweek(id);
    matchesScope.value = scopeFor.gameweekMatches(id, known);
    leaderboardScope.value = scopeFor.gameweekLeaderboard(id, known);
    ensureScope(DO.gameweek, scopeFor.gameweek(id));
    ensureScope(DO.myGameweekMatches, matchesScope.value);
    ensureScope(DO.gameweekLeaderboard, leaderboardScope.value);
    // Everyone's predictions only once the gameweek is known to be locked (see below).
    if (known?.is_locked) ensureScope(DO.predictions, predictionsScope.value);
}, { immediate: true });

const gameweekLoaded = computed(() => isScopeLoaded(DO.gameweek, scopeFor.gameweek(gameweekId.value).key));
const gameweek = computed(() => gameweekLoaded.value ? gameweekDs.currentRecord : undefined);
const gameweekIsLocked = computed(() => !!gameweek.value?.is_locked);
watch(gameweekIsLocked, locked => { if (locked) ensureScope(DO.predictions, predictionsScope.value); }, { immediate: true });

watch(() => gameweek.value?.group_id, groupId => { if (groupId) ensureGroup(groupId); }, { immediate: true });
const groupLoaded = computed(() => !!gameweek.value && isScopeLoaded(DO.group, scopeFor.group(gameweek.value.group_id).key));

const dataLoaded = computed(() =>
    groupLoaded.value
    && isScopeLoaded(DO.myGameweekMatches, matchesScope.value?.key)
    && isScopeLoaded(DO.gameweekLeaderboard, leaderboardScope.value?.key)
    && isScopeLoaded(DO.predictions, predictionsScope.value.key)
);
const loading = computed(() => !gameweekLoaded.value || (gameweekIsLocked.value && !dataLoaded.value));
// #endregion

const groupScoring = computed<GroupScoring | undefined>(() => {
    const group = groupLoaded.value ? groupDs.currentRecord : undefined;
    return group
        ? {
            exact_score_points: group.exact_score_points,
            correct_result_points: group.correct_result_points,
            incorrect_points: group.incorrect_points
        }
        : undefined;
});

const matches = computed(() => dataLoaded.value
    ? myGameweekMatchesDs.data.filter(m => m.gameweek_id === gameweekId.value)
    : []
);

/** Every user who made predictions, with their predictions merged into the matches, by points. */
const allUsers = computed(() => {
    if (!dataLoaded.value) return [];

    const byUser = new Map<string, { user_id: string; username: string; predictions: Map<string, any> }>();
    for (const prediction of predictionsDs.data) {
        let user = byUser.get(prediction.user_id);
        if (!user) {
            user = { user_id: prediction.user_id, username: prediction.username ?? 'Unknown User', predictions: new Map() };
            byUser.set(prediction.user_id, user);
        }
        user.predictions.set(prediction.match_id, prediction);
    }

    const scores = gameweekLeaderboardDs.data.filter(x => x.gameweek_id === gameweekId.value);

    return Array.from(byUser.values())
        .map(user => {
            const score = scores.find(x => x.user_id === user.user_id);
            return {
                user_id: user.user_id,
                username: user.username,
                total_points: score?.total_points ?? 0,
                total_correct_scores: score?.total_correct_scores ?? 0,
                // Read-only copies: the match with this user's prediction (or none).
                matches: matches.value.map(match => {
                    const prediction = user.predictions.get(match.id);
                    return {
                        id: match.id,
                        home_team: match.home_team,
                        away_team: match.away_team,
                        home_team_crest: match.home_team_crest,
                        away_team_crest: match.away_team_crest,
                        match_time: match.match_time,
                        final_home_score: match.final_home_score,
                        final_away_score: match.final_away_score,
                        prediction_id: prediction?.id ?? null,
                        predicted_home_score: prediction?.predicted_home_score ?? null,
                        predicted_away_score: prediction?.predicted_away_score ?? null,
                    };
                }),
            };
        })
        .sort((a, b) => b.total_points - a.total_points);
});

const usersList = computed(() => {
    const query = searchQuery.value.trim().toLowerCase();
    return query ? allUsers.value.filter(user => user.username.toLowerCase().includes(query)) : allUsers.value;
});

const displayedUsers = computed(() => usersList.value.slice(0, displayedUsersCount.value));

// #region Lazy loading
let observer: IntersectionObserver | null = null;

watch(loadMoreTrigger, (el) => {
    observer?.disconnect();
    if (!el) return;
    observer = new IntersectionObserver(
        (entries) => {
            if (entries[0].isIntersecting) loadMoreUsers();
        },
        { rootMargin: '100px' }
    );
    observer.observe(el);
});

onBeforeUnmount(() => observer?.disconnect());

function loadMoreUsers() {
    if (displayedUsersCount.value < usersList.value.length) {
        displayedUsersCount.value += 5;
    }
}
// #endregion
</script>

<style scoped>
.fade-slide-enter-active, .fade-slide-leave-active {
    transition: opacity 0.3s ease, transform 0.3s ease;
}

.fade-slide-enter-from, .fade-slide-leave-to {
    opacity: 0;
    transform: translateY(-10px);
}

.fade-slide-enter-to, .fade-slide-leave-from {
    opacity: 1;
    transform: translateY(0);
}
</style>