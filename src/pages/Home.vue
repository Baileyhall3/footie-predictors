<template>
  <MainContent>
    <!-- <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-2 md:gap-8"> -->
    <div>
      <!-- Welcome Message -->
      <RoundedContainer>
        <h1 class="text-3xl font-bold text-gray-800 mb-2">Welcome{{ myProfileDs.currentRecord ? ', ' + myProfileDs.currentRecord.username : '' }}!</h1>
        <p class="text-gray-600">Track your football predictions and compete with friends.</p>
        <p class="text-gray-600">Need help getting set up? Read all about the app <router-link to="/app-info" class="text-blue-600 hover:underline">here</router-link>.</p>
      </RoundedContainer>
      <!-- <RoundedContainer>
        <h1 class="text-3xl font-bold text-gray-800 mb-2">What's New?</h1>
        <p class="text-gray-600">Track your football predictions and compete with friends.</p>
      </RoundedContainer> -->
    </div>
    
    <!-- Loading State (only until the user's groups are known; each section then loads on its own) -->
    <LoadingScreen v-if="!groupsLoaded" />

    <div v-else>
      <!-- Groups Section -->
      <div class="mb-8">
        <div class="flex justify-between items-center mb-4">
          <h2 class="text-2xl font-bold text-gray-800">Your Groups</h2>
          <router-link to="/create-group">
            <button class="bg-green-600 text-white px-3 py-1 rounded-lg hover:bg-green-700 transition">
              + Create Group
            </button>
          </router-link>
        </div>
        
        <div v-if="userGroups.length" class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          <GroupCard v-for="group in userGroups" :key="group.id" :group="group" />
        </div>
        <div v-else class="bg-white rounded-lg shadow p-6 text-center">
          <p class="text-gray-500 mb-4">You haven't joined any groups yet.</p>
          <router-link to="/groups" class="text-green-600 font-medium hover:text-green-700">
            Browse Groups
          </router-link>
        </div>
      </div>

      <!-- Upcoming Predictions Section -->
      <div class="mb-8">
        <h2 class="text-2xl font-bold text-gray-800 mb-4">Upcoming Matches</h2>

        <LoadingContainer v-if="!matchesLoaded" />
        <div v-else-if="upcomingMatches.length" class="bg-white rounded-lg shadow overflow-hidden p-6">
          <!-- <div class="p-4 border-b border-gray-200">
            <h3 class="font-semibold text-gray-700">Make your predictions</h3>
          </div> -->

          <MatchesCard
            :matches="upcomingMatches.slice(0, 3)"
            :topMargin="0"
          />
        </div>
        <div v-else class="bg-white rounded-lg shadow p-6 text-center">
          <p class="text-gray-500">No upcoming matches to predict.</p>
        </div>
      </div>

      <!-- Leaderboard Section -->
      <div class="mb-8">
        <h2 class="text-2xl font-bold text-gray-800 mb-4">Your Rankings</h2>
        
        <LoadingContainer v-if="!leaderboardsLoaded" />
        <div v-else-if="userPositions.length" class="bg-white rounded-lg shadow overflow-hidden">
          <div class="p-4 border-b border-gray-200">
            <h3 class="font-semibold text-gray-700">Your position in groups</h3>
          </div>
          
          <div class="divide-y divide-gray-200">
            <div v-for="position in userPositions" :key="position.groupId" class="p-4 flex justify-between items-center">
              <div>
                <div class="font-medium">
                  <router-link 
                      :to="`/group/${position.groupId}`" 
                      class="text-blue-600 hover:underline"
                  >
                    {{ position.groupName }}
                  </router-link>
                </div>
                <div class="text-sm text-gray-500">Position: {{ position.position }} of {{ position.totalMembers }}</div>
              </div>
              <div class="text-right">
                <div class="font-semibold text-green-600">{{ position.points }} pts</div>
                <div class="text-xs text-gray-500">
                  {{ position.correctScores }} exact scores
                </div>
              </div>
            </div>
          </div>
          
          <div class="p-4 bg-gray-50 border-t border-gray-200">
            <router-link to="/leaderboards" class="text-green-600 font-medium hover:text-green-700 text-sm">
              View all leaderboards →
            </router-link>
          </div>
        </div>
        <div v-else class="bg-white rounded-lg shadow p-6 text-center">
          <p class="text-gray-500">Join a group to see your rankings.</p>
        </div>
      </div>
    </div>
  </MainContent>
</template>

<script lang="ts">
import { getDataObjectById } from 'supabase-dataobject-core';
import { DO } from '../api/dataObjectStore';

const myProfileDs = getDataObjectById<any>(DO.myProfile)!;
const userGroupsDs = getDataObjectById<any>(DO.userGroups)!;
const upcomingMatchesDs = getDataObjectById<any>(DO.upcomingMatches)!;
const myLeaderboardsDs = getDataObjectById<any>(DO.myLeaderboards)!;
</script>

<script setup lang="ts">
import { computed, watch } from "vue";
import GroupCard from "../components/GroupCard.vue";
import { userStore } from "../store/userStore";
import MatchesCard from "../components/MatchesCard.vue";
import LoadingScreen from "../components/LoadingScreen.vue";
import LoadingContainer from "../components/LoadingContainer.vue";
import { RoundedContainer } from "../components/UI";
import MainContent from "../components/layout/MainContent.vue";
import { ensureScope, ensureUserGroups, isScopeLoaded, myGroupIds, scopeFor } from "../api/dataObjectStore";

// The user's groups are loaded at sign-in; matches and rankings for all of them are
// then loaded with ONE request each (previously one or two requests per group, in sequence).
const userGroupsScope = computed(() => userStore.user ? scopeFor.userGroups(userStore.user.id) : null);
const groupsLoaded = computed(() => !userStore.user || isScopeLoaded(DO.userGroups, userGroupsScope.value?.key));
const groupIds = computed(() => groupsLoaded.value ? myGroupIds() : null);

const matchesScope = computed(() => groupIds.value ? scopeFor.upcomingMatches(groupIds.value) : null);
const leaderboardsScope = computed(() => groupIds.value ? scopeFor.myLeaderboards(groupIds.value) : null);

watch(() => userStore.user?.id, (userId) => { if (userId) ensureUserGroups(userId); }, { immediate: true });
watch(matchesScope, scope => { if (scope) ensureScope(DO.upcomingMatches, scope); }, { immediate: true });
watch(leaderboardsScope, scope => { if (scope) ensureScope(DO.myLeaderboards, scope); }, { immediate: true });

const matchesLoaded = computed(() => isScopeLoaded(DO.upcomingMatches, matchesScope.value?.key));
const leaderboardsLoaded = computed(() => isScopeLoaded(DO.myLeaderboards, leaderboardsScope.value?.key));

const userGroups = computed(() => groupsLoaded.value ? userGroupsDs.data : []);

/** Upcoming matches across all groups, once per real-world match. */
const upcomingMatches = computed(() => {
  if (!matchesLoaded.value) return [];
  const unique = new Map();
  for (const match of upcomingMatchesDs.data) {
    // Same API match in several groups is shown once; custom matches (no API id) by id.
    const key = match.api_match_id ?? match.id;
    if (!unique.has(key)) unique.set(key, match);
  }
  return Array.from(unique.values());
});

/** My position in (up to) the first five groups' active season leaderboards. */
const userPositions = computed(() => {
  if (!leaderboardsLoaded.value) return [];
  return userGroups.value.slice(0, 5).flatMap(group => {
    const leaderboard = myLeaderboardsDs.data.filter(x => x.group_id === group.id);
    const index = leaderboard.findIndex(x => x.user_id === userStore.user?.id);
    if (index === -1) return [];
    const entry = leaderboard[index];
    return [{
      groupId: group.id,
      groupName: group.name,
      position: index + 1,
      totalMembers: leaderboard.length,
      points: entry.total_points,
      correctScores: entry.total_correct_scores
    }];
  });
});
</script>
