<template>
    <MainContent>
        <div class="mb-6">
            <div class="flex flex-col md:flex-row md:items-center md:justify-between gap-4 mb-4">
                <h2 class="text-2xl font-bold">Your Predictions</h2>
                <SearchBar2 v-if="allUserGroups.length > 0" v-model="searchQuery" placeholder="Search for group..." />
            </div>
            <LoadingScreen v-if="isLoading" />
            <template v-else-if="allUserGroups.length > 0">
                <div v-for="group in userGroups" :key="group.id">
                    <RoundedContainer v-if="group.gameweek" collapsable>
                        <template #header>
                            <div class=" flex items-center">
                                <img :src="group.icon_url ?? '/images/green-football-md.png'" class="w-10 h-10 mr-3" alt="Group Logo"/>
                                <h3 class="text-xl font-semibold">
                                    <router-link 
                                        :to="`/group/${group.id}`" 
                                        class="hover:text-blue-600"
                                    >
                                        {{ group.name }}
                                    </router-link>
                                </h3>
                            </div>
                        </template>
                        
                        <div>
                            <PredictionsCard 
                                :matches="group.matches"
                                :locked="group.gameweek.is_locked || !group.gameweek.is_active"
                                :includeSubmitBtn="!group.gameweek.is_locked && group.gameweek.is_active"
                                showActualAndPredictedScores
                                showLockedIcon
                                :groupScoring="{ 
                                    exact_score_points: group.exact_score_points,
                                    correct_result_points: group.correct_result_points,
                                    incorrect_points: group.incorrect_points
                                }"      
                                :deadline="group.gameweek.deadline"
                                :totalPoints="group.totalPoints"
                            >
                                <template #header>
                                    <router-link 
                                        :to="`/gameweek/${group.gameweek.id}`" 
                                        class="text-xl  hover:text-blue-600"
                                    >
                                        <h3 class="text-xl font-semibold">
                                            Gameweek {{ group.gameweek.week_number }}
                                        </h3>
                                    </router-link>
                                </template>
                            </PredictionsCard>
                        </div>
                    </RoundedContainer>
                </div>
            </template>
            <NoGroupsJoined v-else />
        </div>
    </MainContent>
</template>

<script lang="ts">
import { getDataObjectById } from 'supabase-dataobject-core';
import { DO } from '../api/dataObjectStore';

const userGroupsDs = getDataObjectById<any>(DO.userGroups)!;
const myActiveGameweeksDs = getDataObjectById<any>(DO.myActiveGameweeks)!;
const myActiveMatchesDs = getDataObjectById<any>(DO.myActiveMatches)!;
</script>

<script setup lang="ts">
import { ref, computed, watch } from "vue";
import { userStore } from "../store/userStore";
import LoadingScreen from "../components/LoadingScreen.vue";
import PredictionsCard from "../components/PredictionsCard.vue";
import { SearchBar2 } from '../components/UI/input';
import { RoundedContainer } from "../components/UI";
import NoGroupsJoined from "../components/UI/NoGroupsJoined.vue";
import MainContent from "../components/layout/MainContent.vue";
import { ensureScope, ensureUserGroups, isScopeLoaded, myGroupIds, scopeFor } from "../api/dataObjectStore";

const searchQuery = ref<string>('');

// One request for the active gameweeks of all my groups and one for their matches
// (with my predictions), instead of 1 + 2 requests per group.
const userGroupsScope = computed(() => userStore.user ? scopeFor.userGroups(userStore.user.id) : null);
const groupsLoaded = computed(() => isScopeLoaded(DO.userGroups, userGroupsScope.value?.key));
const groupIds = computed(() => groupsLoaded.value ? myGroupIds() : null);
const gameweeksScope = computed(() => groupIds.value ? scopeFor.myActiveGameweeks(groupIds.value) : null);
const matchesScope = computed(() => groupIds.value ? scopeFor.myActiveMatches(groupIds.value) : null);

watch(() => userStore.user?.id, (userId) => { if (userId) ensureUserGroups(userId); }, { immediate: true });
watch(gameweeksScope, scope => { if (scope) ensureScope(DO.myActiveGameweeks, scope); }, { immediate: true });
watch(matchesScope, scope => { if (scope) ensureScope(DO.myActiveMatches, scope); }, { immediate: true });

const isLoading = computed(() =>
    !groupsLoaded.value
    || !isScopeLoaded(DO.myActiveGameweeks, gameweeksScope.value?.key)
    || !isScopeLoaded(DO.myActiveMatches, matchesScope.value?.key)
);

/** My groups that have an active gameweek, latest deadline first, with that gameweek's matches. */
const allUserGroups = computed(() => {
    if (isLoading.value) return [];
    return userGroupsDs.data
        .map(group => {
            const gameweek = myActiveGameweeksDs.data.find(gw => gw.group_id === group.id);
            if (!gameweek) return null;
            const matches = myActiveMatchesDs.data.filter(m => m.gameweek_id === gameweek.id);
            return {
                id: group.id,
                name: group.name,
                icon_url: group.icon_url,
                exact_score_points: group.exact_score_points,
                correct_result_points: group.correct_result_points,
                incorrect_points: group.incorrect_points,
                gameweek,
                matches,
                totalPoints: matches[0]?.my_gameweek_points ?? 0,
            };
        })
        .filter(Boolean)
        .sort((a, b) => new Date(b.gameweek.deadline).getTime() - new Date(a.gameweek.deadline).getTime());
});

const userGroups = computed(() => {
    const query = searchQuery.value.trim().toLowerCase();
    return query
        ? allUserGroups.value.filter(group => group.name.toLowerCase().includes(query))
        : allUserGroups.value;
});
</script>
