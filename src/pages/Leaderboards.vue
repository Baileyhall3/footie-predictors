<template>
    <MainContent>
        <div class="mb-6">
            <div class="flex flex-col md:flex-row md:items-center md:justify-between gap-4 mb-4">
                <h2 class="text-2xl font-bold">Your Rankings</h2>
                <SearchBar2 v-if="allUserGroups.length > 0" v-model="searchQuery" placeholder="Search for group..." />
            </div>
            <LoadingScreen v-if="isLoading" />
            <template v-else>
                <template v-if="allUserGroups.length > 0">
                    <div v-for="group in userGroups" :key="group.id">
                        <div class="bg-white shadow rounded-xl p-6 mb-8">
                            <div class="flex justify-between items-center mb-4">
                                <div class="flex items-center">
                                    <img :src="group.icon_url ?? '/images/green-football-md.png'" class="w-10 h-10 mr-3" alt="Group Logo"/>
                                    <h3 class="text-xl font-semibold">
                                        <router-link 
                                            :to="`/group/${group.id}`" 
                                            class="text-blue-600 hover:underline"
                                        >
                                            {{ group.name }}
                                        </router-link>
                                    </h3>
                                </div>
                                <!-- <router-link 
                                    :to="`/group/${group.id}/leaderboards`" 
                                    class="text-sm text-blue-600 hover:underline"
                                >
                                    View Full Leaderboard →
                                </router-link> -->
                            </div>

                            <div v-if="group.leaderboard && group.leaderboard.length">
                                <LeaderboardCard 
                                    :leaderboard="group.leaderboard"
                                    previewOnly
                                />
                            </div>
                            <p v-else class="text-gray-500 py-2">No leaderboard data available.</p>
                            <!-- <div class="p-4">
                                <router-link to="/leaderboards" class="text-green-600 font-medium hover:text-green-700 text-sm">
                                View all leaderboards →
                                </router-link>
                            </div> -->
                        </div>
                    </div>
                </template>
                <NoGroupsJoined v-else />
            </template>
        </div>
    </MainContent>
</template>

<script lang="ts">
import { getDataObjectById } from 'supabase-dataobject-core';
import { DO } from '../api/dataObjectStore';

const userGroupsDs = getDataObjectById<any>(DO.userGroups)!;
const myLeaderboardsDs = getDataObjectById<any>(DO.myLeaderboards)!;
const myHistoryLatestDs = getDataObjectById<any>(DO.myLeaderboardHistoryLatest)!;
</script>

<script setup lang="ts">
import { ref, computed, watch } from "vue";
import { userStore } from "../store/userStore";
import LeaderboardCard from "../components/LeaderboardCard.vue";
import LoadingScreen from "../components/LoadingScreen.vue";
import { SearchBar2 } from '../components/UI/input';
import NoGroupsJoined from '../components/UI/NoGroupsJoined.vue';
import MainContent from "../components/layout/MainContent.vue";
import { ensureScope, ensureUserGroups, isScopeLoaded, myGroupIds, scopeFor } from "../api/dataObjectStore";
import { withMovement } from "../utils/leaderboard";

const searchQuery = ref<string>('');

// One request for the active season leaderboards of all my groups and one for their
// movement history, instead of 2 requests per group.
const userGroupsScope = computed(() => userStore.user ? scopeFor.userGroups(userStore.user.id) : null);
const groupsLoaded = computed(() => isScopeLoaded(DO.userGroups, userGroupsScope.value?.key));
const groupIds = computed(() => groupsLoaded.value ? myGroupIds() : null);
const leaderboardsScope = computed(() => groupIds.value ? scopeFor.myLeaderboards(groupIds.value) : null);
const historyScope = computed(() => groupIds.value ? scopeFor.myLeaderboardHistoryLatest(groupIds.value) : null);

watch(() => userStore.user?.id, (userId) => { if (userId) ensureUserGroups(userId); }, { immediate: true });
watch(leaderboardsScope, scope => { if (scope) ensureScope(DO.myLeaderboards, scope); }, { immediate: true });
watch(historyScope, scope => { if (scope) ensureScope(DO.myLeaderboardHistoryLatest, scope); }, { immediate: true });

const isLoading = computed(() =>
    !groupsLoaded.value
    || !isScopeLoaded(DO.myLeaderboards, leaderboardsScope.value?.key)
    || !isScopeLoaded(DO.myLeaderboardHistoryLatest, historyScope.value?.key)
);

/** My groups that have leaderboard data, each with its leaderboard (+ movement). */
const allUserGroups = computed(() => {
    if (isLoading.value) return [];
    return userGroupsDs.data
        .map(group => {
            const leaderboard = withMovement(
                myLeaderboardsDs.data.filter(x => x.group_id === group.id),
                myHistoryLatestDs.data.filter(x => x.group_id === group.id)
            );
            return leaderboard.length ? { id: group.id, name: group.name, icon_url: group.icon_url, leaderboard } : null;
        })
        .filter(Boolean);
});

const userGroups = computed(() => {
    const query = searchQuery.value.trim().toLowerCase();
    return query
        ? allUserGroups.value.filter(group => group.name.toLowerCase().includes(query))
        : allUserGroups.value;
});
</script>
