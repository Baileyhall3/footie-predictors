<template>
  <DoesNotExist v-if="!groupExists" />
  <!-- Loading State: only until the group itself (+ members, seasons) has loaded -->
  <LoadingScreen v-else-if="!groupLoaded" />
  <template v-else>
    <!-- Error State -->
    <div v-if="error" class="bg-red-50 border border-red-200 text-red-800 rounded-lg p-4 mb-6">
      <p class="font-medium">Error loading group data</p>
      <p class="text-sm">{{ error }}</p>
      <button @click="load(true)" class="mt-2 text-sm text-red-700 underline">Try again</button>
    </div>

    <!-- Content (only shown when not loading and no error) -->
    <div v-if="!error && group" class="flex flex-col h-full">
      <template v-if="group?.iAmMember && !group?.joinRequestSent">
        <GroupMobileHeader v-if="isMobileNav && (group?.iAmMember || (group?.is_public && !group?.iAmMember))">
          <template #actions>
            <GroupActionItems 
              :group="group" 
              :activeSeason="activeSeason"
              :active-gameweek="activeGameweek"
              @leftGroupClicked="updateMemberStatus(false, false)"
            />
          </template>
        </GroupMobileHeader>
        <!-- Group header Section -->
        <TabbedPage>
          <template #header>
             <PageHeader>
              <template #header>
                <img 
                  :src="group?.icon_url ?? '/images/green-football-md.png'" 
                  class="w-10 h-10 flex-shrink-0" 
                  alt="Group Logo"
                />
                <h2 class="text-2xl font-bold truncate">{{ group?.name }}</h2>
              </template>
              <template #actionItems>
                <GroupActionItems 
                  v-if="!isMobileNav"
                  :group="group" 
                  :activeSeason="activeSeason"
                  :active-gameweek="activeGameweek"
                  @leftGroupClicked="updateMemberStatus(false, false)"
                />
              </template>
              <template #details>
                <p class="text-gray-500" v-if="group?.description">{{ group?.description }}</p>
              </template>
            </PageHeader>
          </template>
          <LoadingContainer v-if="!gameweeksLoaded" bgColor="none" />
          <Tabs v-else :key="groupId">
            <Tab header="Overview">
              <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-2 md:gap-8">
                <RoundedContainer headerText="Group Info">
                  <p class="text-sm text-gray-600"><span class="font-semibold">Owner:</span> {{ group?.owner }}</p>
                  <p class="text-sm text-gray-600 mt-1"><span class="font-semibold">Established:</span> {{ DateUtils.toLongDate(group?.created_at) }}</p>
                  <p class="text-sm text-gray-600 mt-1"><span class="font-semibold">Scoring System:</span> {{ getScoringSystem(group) }}</p>
                
                  <p v-if="group.is_public" class="text-sm text-gray-600 mt-1"><span class="font-semibold">Public:</span> Anyone can join</p>
                  <p v-else class="text-sm text-gray-600 mt-1"><span class="font-semibold">Private:</span> Join by PIN or request approval</p>
                </RoundedContainer>
                <RoundedContainer>
                  <template #header>
                      <h3 class="text-xl font-semibold">
                          <router-link 
                              :to="`/season/${activeSeason?.id}`" 
                              class="text-blue-600 hover:underline"
                          >
                              {{ activeSeason?.name }}
                          </router-link>
                      </h3>
                  </template>
                  <div class="mb-4 grid grid-cols-2 gap-4 text-sm md:grid-cols-4">
                    <div class="flex flex-col">
                      <span class="opacity-75">Start&nbsp;Date</span>
                      <span class="font-medium">
                        {{ activeSeason?.start_date ? DateUtils.toShortDate(activeSeason.start_date) : 'TBD' }}
                      </span>
                    </div>
  
                    <div class="flex flex-col">
                      <span class="opacity-75">End&nbsp;Date</span>
                      <span class="font-medium">
                        {{ activeSeason?.end_date ? DateUtils.toShortDate(activeSeason.end_date) : '—' }}
                      </span>
                    </div>
                  </div>
                  <p class="text-sm text-gray-500" v-if="group?.iAmOwner && activeSeason?.is_finished">
                    This season has now ended. 
                    <span class="text-blue-600 hover:underline hover:cursor-pointer" @click="createSeasonDialog.show()">
                      Create a new season
                    </span> 
                    to begin predicting once more!
                  </p>
                </RoundedContainer>
              </div>

              <RoundedContainer v-if="gameweeks.length === 0 && !activeSeason?.is_finished && !activeSeason?.competition_season_id && group.iAmAdmin " class="mx-auto text-center">
                <h2 class="text-xl font-semibold mb-2">You haven't created a gameweek yet</h2>
                <p class="text-gray-600 mb-6">Set one up now to start predicting with your group members!</p>
                <router-link :to="`/group/${group?.id}/create-gameweek`">
                  <button class="px-6 py-2 bg-green-600 hover:bg-green-700 text-white font-semibold rounded-lg transition">
                    Create Gameweek
                  </button>
                </router-link>
              </RoundedContainer>

              <RoundedContainer v-if="prevGwLeaderboard.length && !activeGameweek?.is_locked && currentUserPrevGameweekData" collapsable>
                <template #header>
                  <h3 class="text-xl font-semibold">
                    <router-link 
                        :to="`/gameweek/${prevGameweek?.id}`" 
                        class="text-blue-600 hover:underline"
                    >
                        Previous Gameweek
                    </router-link>
                  </h3>
                </template>
                <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                  <StatRow icon="📈" label="Position" :value="currentUserPrevGameweekData.position" />
                  <StatRow icon="🔥" label="Total Points" :value="currentUserPrevGameweekData.total_points" />
                  <StatRow icon="✅" label="Correct Results" :value="currentUserPrevGameweekData.total_correct_results" />
                  <StatRow icon="🎯" label="Correct Scores" :value="currentUserPrevGameweekData.total_correct_scores" />
                </div>
              </RoundedContainer>
  
              <template v-if="activeGameweek && activeGameweek?.is_finished && Object.keys(gameweekWinner).length > 0">
                <GameweekWinnerCard 
                  :username="gameweekWinner.username"
                  :totalPoints="gameweekWinner.total_points"
                  :isCurrentUser="gameweekWinner.userIsGameweekWinner"
                  :weekNumber="activeGameweek?.week_number"
                />
              
                <RoundedContainer class="mx-auto text-center" v-if="group.iAmAdmin">
                  <h2 class="text-xl font-semibold mb-2">Active gameweek has finished</h2>
                  <p class="text-gray-600 mb-6">Set up a new gameweek to keep predicting with your group members!</p>
                  <router-link :to="`/group/${group?.id}/create-gameweek`">
                    <button class="px-6 py-2 bg-green-600 hover:bg-green-700 text-white font-semibold rounded-lg transition">
                      Create Gameweek
                    </button>
                  </router-link>
                </RoundedContainer>
              </template>

              <GroupLeaderboard 
                :groupId="group.id" 
                :activeGameweekId="activeGameweek ? activeGameweek.id : null" 
                :seasonId="group?.active_season_id" 
                hide-history-chart
                leaderboardTitle="Season Leaderboard"
              />
  
              <!-- Predictions section -->
              <div class="bg-white shadow-lg rounded-xl p-6 mb-8" v-if="activeGameweek">
                <LoadingContainer v-if="!matchesLoaded" bgColor="none" />
                <div v-else-if="matches.length > 0">
                  <PredictionsCard
                      :matches="matches"
                      :locked="activeGameweek?.is_locked"
                      :gameweekId="activeGameweek?.id"
                      header="Your Predictions"
                      showLockedIcon
                      allowCollapse
                      :matchesClickable="activeGameweek?.is_locked"
                      :totalPoints="activeGameweek?.is_locked ? currentUserGameweekData?.total_points : null"
                      :group-scoring="groupScoring"
                      :show-actual-and-predicted-scores="true"
                      :members="compareMembers"
                      :memberPredictions="memberPredictions"
                      @member-selected="onCompareMemberSelected"
                      :deadline="activeGameweek?.deadline"
                    >
                    <template #header>
                      <router-link 
                        :to="`/gameweek/${activeGameweek.id}`" 
                        class="text-xl  hover:text-blue-600"
                      >
                        <h3 class="text-xl font-semibold">
                          GW-{{ activeGameweek?.week_number }} Predictions
                        </h3>
                    </router-link>
                    </template>
                  </PredictionsCard>
                </div>
                <p v-else class="text-gray-500">No predictions made for this gameweek yet.</p>
              </div>
            </Tab>
            <Tab :header="`Gameweek ${activeGameweek.week_number}`" v-if="activeGameweek">
              <RoundedContainer headerText="Gameweek Stats" v-if="activeGameweek.is_locked">
                <LoadingContainer v-if="!gwLeaderboardLoaded" bgColor="none" />
                <div v-else class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                    <StatRow icon="🔥" label="Total Points" :value="currentUserGameweekData?.total_points" />
                    <StatRow icon="📈" label="Position" :value="currentUserGameweekData?.position" />
                    <StatRow icon="🥇" :label="activeGameweek.is_finished ? 'Winner' : 'Current Leader'" :value="currentLeader?.username" />
                    <StatRow icon="🎯" label="Most Correct Scores" :value="`${userMostCorrectScores?.total_correct_scores} (${userMostCorrectScores?.username}) `" />
                </div>
              </RoundedContainer>
              <RoundedContainer>
                <LoadingContainer v-if="!matchesLoaded" bgColor="none" />
                <PredictionsCard
                    v-else-if="matches.length > 0"
                    :matches="matches"
                    :locked="activeGameweek?.is_locked"
                    :gameweekId="activeGameweek?.id"
                    header="Your Predictions"
                    showLockedIcon
                    allowCollapse
                    :matchesClickable="activeGameweek?.is_locked"
                    :totalPoints="activeGameweek?.is_locked ? currentUserGameweekData?.total_points : null"
                    :group-scoring="groupScoring"
                    showActualAndPredictedScores
                    :members="compareMembers"
                    :memberPredictions="memberPredictions"
                    @member-selected="onCompareMemberSelected"
                  >
                    <template #header>
                      <router-link 
                        :to="`/gameweek/${activeGameweek.id}`" 
                        class="text-xl  hover:text-blue-600"
                      >
                        <h3 class="text-xl font-semibold">
                          GW-{{ activeGameweek?.week_number }} Predictions
                        </h3>
                    </router-link>
                    </template>
                  </PredictionsCard>
                <p v-else class="text-gray-500">No predictions made for this gameweek yet.</p>
              </RoundedContainer>
  
              <RoundedContainer headerText="Current Standings" v-if="activeGameweek?.is_locked">
                <p v-if="gwLeaderboardLastUpdated" class="text-gray-500">Last Updated: {{ DateUtils.toDateTime(gwLeaderboardLastUpdated) }}</p>
                <LoadingContainer v-if="!gwLeaderboardLoaded" bgColor="none" />
                <div v-else-if="gwLeaderboard.length">
                  <LeaderboardCard 
                    :leaderboard="gwLeaderboard"
                    :gameweekId="activeGameweek?.id"
                    :includeUserPredictionLink="activeGameweek?.is_locked"
                    :winnerId="activeGameweek?.winner_id"
                  />
                </div>
                <p v-else class="text-gray-500 py-2">No leaderboard data available.</p>
              </RoundedContainer>
            </Tab>
            <Tab header="Seasons">
              <RoundedContainer v-if="seasons?.length">
                <template v-for="(season, index) in seasons" :key="season.id">
                  <div class="flex justify-between items-center py-3" :class="{ 'border-b' : index !== seasons.length - 1}">
                      <div>
                          <div class="items-center flex">
                              <router-link :to="`/season/${season.id}`" class="text-blue-600 hover:underline font-medium">
                                  {{ season.name }}
                              </router-link>
                          </div>
                          <div class="text-sm text-gray-500">
                              {{ season.start_date ? DateUtils.toShortDate(season.start_date) : 'TBD' }} - 
                              {{ season.end_date ? DateUtils.toShortDate(season.end_date) : 'TBD' }}
                          </div>
                      </div>
                    
                      <div class="flex items-center gap-2">
                          <div v-if="season.id === activeSeason?.id" class="text-sm bg-purple-100 text-purple-800 px-3 py-1 rounded-full transition">
                              Active
                          </div>
                      </div>
                  </div>
                </template>
              </RoundedContainer>
            </Tab>
            <Tab header="Leaderboard">
              <GroupLeaderboard :groupId="group.id" :activeGameweekId="activeGameweek ? activeGameweek.id : null" :seasonId="group?.active_season_id" />
            </Tab>
            <Tab header="Stats">
              <CombinedGroupStats :groupId="group.id" :seasonId="group?.active_season_id" />
            </Tab>
            <Tab header="Members" v-if="group?.iAmMember || (group?.iAmMember && group.is_public)">
              <RoundedContainer :headerText="`Join Requests (${requestMembers.length})`" v-if="group?.iAmAdmin && requestMembers.length > 0">
                <!-- <template #headerContent>
                  <div class="flex">
                    <button 
                      @click="approveAllRequests()"
                      class="text-sm bg-green-600 text-white px-3 py-1 me-2 rounded hover:bg-green-700 transition"
                    >
                      Approve All
                    </button>
                    <button 
                      @click="rejectAllRequests()"
                      class="text-xs bg-red-100 text-red-800 px-2 py-1 rounded transition"
                    >
                      Reject All
                    </button>
                  </div>
                </template>             -->
                <div v-if="members.length">
                  <MembersCard :members="requestMembers">
                    <template #additionalContent="{ member }">
                      <Dropdown>
                        <template #items>
                            <button
                                @click="approveMember(member)"
                                class="dropdown-item item-separator"
                            >
                                Approve
                            </button>
                            <button
                                @click="removeMember(member)"
                                class="dropdown-item text-red-600"
                            >
                                Reject
                            </button>
                          </template>
                      </Dropdown>
                    </template>
                  </MembersCard>
                </div>
              </RoundedContainer>
              <RoundedContainer :headerText="`Members (${members.length})`" v-if="group?.iAmMember || (group?.iAmMember && group.is_public)">
                <template #headerContent v-if="group?.iAmAdmin">
                  <!-- <button 
                    v-if="members.length != group.max_members" 
                    @click="openCreateMemberDialog()"
                    class="text-sm bg-green-600 text-white px-3 py-1 rounded hover:bg-green-700 transition"
                  >
                    + Add Member
                  </button> -->
                  <button 
                    v-if="members.length === group.max_members"
                    class="text-xs bg-red-100 text-red-800 px-2 py-1 rounded transition cursor-default"
                  >
                    Max Members Reached
                  </button>
                </template>            
                <div v-if="members.length">
                  <MembersCard 
                    :members="members"
                    :groupOwner="groupOwner"
                    :gameweek="activeGameweek"
                    includeProfileLink
                    :groupId="group?.id"
                    @update-admin-status="updateMemberAdminStatus"
                    @member-removed="confirmRemoveMember"
                  />
                </div>
                <p v-else class="text-gray-500 py-2">No members yet.</p>
              </RoundedContainer>
            </Tab>
          </Tabs>
        </TabbedPage>
      </template>
      <RoundedContainer v-else class="max-w-xl mx-auto mt-10 text-center">
        <div class="flex justify-center items-center gap-3 min-w-0 max-w-full flex-1 mb-4">
          <img 
            :src="group?.icon_url ?? '/images/green-football-md.png'" 
            class="w-10 h-10 flex-shrink-0" 
            alt="Group Logo"
            />
          <h2 class="text-2xl font-bold truncate">{{ group?.name }}</h2>
        </div>
        <h2 class="text-xl font-semibold mb-2">You're not part of this group yet</h2>
        <p class="text-gray-600 mb-6">Join now to start predicting, competing on the leaderboard, and more!</p>
        <button @click="tryJoinGroup" 
          class="px-6 py-2 bg-green-600 hover:bg-green-700 text-white font-semibold rounded-lg transition mb-6"
        >
          {{ group?.is_public ? 'Join Group' : 'Enter PIN' }}
        </button>
        <p class="text-gray-600 mb-6" v-if="!group?.is_public && !group?.joinRequestSent">
          Don't know the PIN? 
          <span class="text-blue-600 hover:underline cursor-pointer" @click="updateMemberStatus(true, true)">Send a join request</span>
           and the group admin can approve your membership.
        </p>
        <p class="text-gray-600 mb-6" v-else-if="!group?.is_public && group?.joinRequestSent">
          Join request sent. 
          <span class="text-red-600 hover:underline cursor-pointer" @click="updateMemberStatus(false, true)">Cancel</span> 
        </p>
      </RoundedContainer>
    </div>  
  </template>

  <PinDialog ref="pinDialog" :groupId="groupId" @submit-pin="updateMemberStatus(true, false)" />
  <DeleteConfirm ref="removeMemberConfirm" :title="deleteConfirmTitle" :message="deleteConfirmMsg" :confirmText="deleteConfirmText" />
  <CreateGroupMember ref="createMemberDialog" :groupId="groupId" :seasonId="activeSeason?.id" />
  <CreateSeason v-if="group" :group="group" ref="createSeasonDialog" />
</template>

<script lang="ts">
import { getDataObjectById } from 'supabase-dataobject-core';
import { DO } from '../api/dataObjectStore';

const groupDs = getDataObjectById<any>(DO.group)!;
const groupMembersDs = getDataObjectById<any>(DO.groupMembers)!;
const groupSeasonsDs = getDataObjectById<any>(DO.groupSeasons)!;
const seasonGameweeksDs = getDataObjectById<any>(DO.seasonGameweeks)!;
const myGameweekMatchesDs = getDataObjectById<any>(DO.myGameweekMatches)!;
const gameweekLeaderboardDs = getDataObjectById<any>(DO.gameweekLeaderboard)!;
const predictionsDs = getDataObjectById<any>(DO.predictions)!;
</script>

<script setup lang="ts">
import { ref, computed, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { userStore } from "../store/userStore";
import LoadingScreen from "../components/LoadingScreen.vue";
import LoadingContainer from "../components/LoadingContainer.vue";
import DateUtils from "../utils/dateUtils";
import PredictionsCard from "../components/PredictionsCard.vue";
import PinDialog from "../components/PinDialog.vue";
import DeleteConfirm from "../components/DeleteConfirm.vue";
import CreateGroupMember from "../components/CreateGroupMember.vue";
import LeaderboardCard from "../components/LeaderboardCard.vue";
import { toast } from "vue3-toastify";
import "vue3-toastify/dist/index.css";
import MembersCard from "../components/MembersCard.vue";
import DoesNotExist from "../components/DoesNotExist.vue";
import StatRow from "../components/StatRow.vue";
import GameweekWinnerCard from '../components/GameweekWinnerCard.vue';
import Tabs from "../components/UI/Tabs.vue";
import Tab from "../components/UI/Tab.vue";
import RoundedContainer from "../components/UI/RoundedContainer.vue";
import CombinedGroupStats from "./CombinedGroupStats.vue";
import GroupLeaderboard from "./GroupLeaderboard.vue";
import Dropdown from "../components/UI/Dropdown.vue";
import PageHeader from "../components/PageHeader.vue";
import TabbedPage from '../components/layout/TabbedPage.vue';
import type { Season, Gameweek, Group, GroupMember, GwLeaderboardEntry, GroupScoring } from '../types';
import GroupMobileHeader from "../components/nav/GroupMobileHeader.vue";
import { useLayout } from "../shared";
import GroupActionItems from "../components/UI/actionItems/Group.vue";
import CreateSeason from "../components/dialogs/CreateSeason.vue";
import {
  ensureActiveGameweek,
  ensureActiveSeason,
  ensureGroup,
  ensureScope,
  isScopeLoaded,
  scopeFor,
} from "../api/dataObjectStore";
import {
  approveMember as approveMemberAction,
  joinGroup,
  leaveGroup,
  removeMember as removeMemberAction,
  setMemberAdmin,
} from "../api/actions";

const route = useRoute();
const router = useRouter();
const { isMobileNav } = useLayout();

const pinDialog = ref(null);
const removeMemberConfirm = ref(null);
const createMemberDialog = ref(null);
const createSeasonDialog = ref(null);

const error = ref<string | null>(null);
const deleteConfirmMsg = ref<string>('');
const deleteConfirmTitle = ref<string>('');
const deleteConfirmText = ref<string>('Confirm');

const groupId = computed(() => String(route.params.id || route.query.id || ''));

// #region Loading
// Everything the page shows is requested at once, in parallel (one round trip).
// Each call is a no-op if that data is already loaded for this group, so coming back
// to the page, or arriving from another page of the same group, is instant.
function load(force = false) {
  if (!groupId.value) {
    error.value = 'Group ID is missing';
    return;
  }
  error.value = null;
  ensureGroup(groupId.value, force);
  ensureActiveSeason(groupId.value, force);
  ensureActiveGameweek(groupId.value, force);
}

watch(groupId, () => load(), { immediate: true });

const groupLoaded = computed(() =>
  isScopeLoaded(DO.group, scopeFor.group(groupId.value).key)
  && isScopeLoaded(DO.groupMembers, scopeFor.groupMembers(groupId.value).key)
  && isScopeLoaded(DO.groupSeasons, scopeFor.groupSeasons(groupId.value).key)
);
const gameweeksLoaded = computed(() =>
  isScopeLoaded(DO.seasonGameweeks, scopeFor.seasonData(groupId.value, null).key)
);
const matchesLoaded = computed(() =>
  isScopeLoaded(DO.myGameweekMatches, scopeFor.activeGameweekMatches(groupId.value).key)
);
const gwLeaderboardLoaded = computed(() =>
  isScopeLoaded(DO.gameweekLeaderboard, scopeFor.activeGameweekLeaderboards(groupId.value).key)
);
// #endregion

// #region Group
const group = computed<Group | undefined>(() => groupLoaded.value ? groupDs.currentRecord : undefined);
const groupExists = computed(() => !groupLoaded.value || !!group.value);

const groupOwner = computed(() => group.value
  ? { id: group.value.admin_id, username: group.value.owner }
  : undefined
);

const groupScoring = computed<GroupScoring | undefined>(() => group.value
  ? {
      exact_score_points: group.value.exact_score_points,
      correct_result_points: group.value.correct_result_points,
      incorrect_points: group.value.incorrect_points
    }
  : undefined
);

const allMembers = computed<GroupMember[]>(() => groupLoaded.value ? groupMembersDs.data : []);
const members = computed(() => allMembers.value.filter(x => !x.has_requested));
const requestMembers = computed(() => allMembers.value.filter(x => x.has_requested));

const seasons = computed<Season[]>(() => groupLoaded.value ? groupSeasonsDs.data : []);
const activeSeason = computed(() => seasons.value.find(x => x.id === group.value?.active_season_id));
// #endregion

// #region Gameweeks
const gameweeks = computed<Gameweek[]>(() => gameweeksLoaded.value ? seasonGameweeksDs.data : []);
const activeGameweek = computed(() => gameweeks.value.find(x => x.is_active));
const prevGameweek = computed(() => activeGameweek.value && gameweeks.value.length > 1
  ? gameweeks.value.find(x => x.week_number === activeGameweek.value!.week_number - 1)
  : undefined
);

const matches = computed(() => matchesLoaded.value ? myGameweekMatchesDs.data : []);

const gameweekStandings = (gameweekId?: string): GwLeaderboardEntry[] =>
  gwLeaderboardLoaded.value && gameweekId
    ? gameweekLeaderboardDs.data.filter(x => x.gameweek_id === gameweekId)
    : [];

const gwLeaderboard = computed(() => gameweekStandings(activeGameweek.value?.id));

/** Other (approved) members to compare predictions with, once the active gameweek is locked. */
const compareMembers = computed(() => activeGameweek.value?.is_locked
  ? members.value
      .filter(x => x.user_id !== userStore.user?.id)
      .map(x => ({
        user_id: x.user_id,
        username: x.username,
        profile_picture_url: x.profile_picture_url,
        bg_colour: x.bg_colour,
      }))
  : []
);

// Everyone's predictions for the active gameweek are only loaded once a member is picked.
const predictionsScope = computed(() => activeGameweek.value ? scopeFor.gameweekPredictions(activeGameweek.value.id) : undefined);
const memberPredictions = computed(() => predictionsScope.value && isScopeLoaded(DO.predictions, predictionsScope.value.key)
  ? predictionsDs.data.filter(p => p.gameweek_id === activeGameweek.value!.id)
  : []
);

function onCompareMemberSelected(userId: string | null) {
  if (userId && predictionsScope.value) ensureScope(DO.predictions, predictionsScope.value);
}
const prevGwLeaderboard = computed(() => gameweekStandings(prevGameweek.value?.id));

const currentUserGameweekData = computed(() => gwLeaderboard.value.find(x => x.user_id == userStore.user?.id));
const currentUserPrevGameweekData = computed(() => prevGwLeaderboard.value.find(x => x.user_id == userStore.user?.id));
const currentLeader = computed(() => gwLeaderboard.value.find(x => x.position == 1));
const userMostCorrectScores = computed(() => gwLeaderboard.value.reduce((max, user) =>
  user.total_correct_scores > max.total_correct_scores ? user : max, gwLeaderboard.value[0]
));
const gwLeaderboardLastUpdated = computed(() => {
  const updatedAt = gwLeaderboard.value[0]?.updated_at;
  return updatedAt ? new Date(updatedAt) : null;
});

/** Winner of a finished active gameweek (only once scores exist, as before). */
const gameweekWinner = computed(() => {
  const leader = currentLeader.value as any;
  if (!activeGameweek.value?.is_finished || !leader?.has_score) return {};
  return {
    user_id: leader.user_id,
    username: leader.username,
    total_points: leader.total_points,
    userIsGameweekWinner: leader.user_id === userStore.user?.id,
  };
});
// #endregion

// #region Membership
const updateMemberAdminStatus = async (member: GroupMember) => {
  const { error: updateError } = await setMemberAdmin(member, !member.is_admin);
  if (updateError) return;

  toast(`${member.username}'s admin status updated!`, {
    "type": "success",
    "position": "top-center"
  });
}

const confirmRemoveMember = async (member: GroupMember) => {
  deleteConfirmMsg.value = `Are you sure you want to remove ${member.username} from the group? ${member.is_fake ? ' This will also delete this user.' : ''}`;
  deleteConfirmTitle.value = 'Remove Member';
  deleteConfirmText.value = 'Confirm';
  const confirmed = await removeMemberConfirm.value?.show();
  if (confirmed) {
    removeMember(member);
  }
};

async function tryJoinGroup() {
  if (group.value.max_members === members.value.length) {
    toast("Unable to join group as it has reached maximum members.", {
      "type": "error",
      "position": "top-center"
    })
    return;
  }
  if (group.value.is_public) {
      updateMemberStatus(true, false);
  } else {
    await pinDialog.value?.show();
  }
}

async function updateMemberStatus(isJoining: boolean, isRequesting: boolean) {
  if (isJoining) {
    const { error: joinError } = await joinGroup(groupId.value, group.value?.active_season_id ?? null, isRequesting);
    if (joinError) {
      error.value = joinError.message || 'An error occurred while joining group';
      return;
    }
    toast(isRequesting ? "Join request sent!" : "Successfully joined group!", {
      "type": "success",
      "position": "top-center"
    });
  } else {
    // Includes pending requests, so "Cancel join request" works too.
    const userMembership = allMembers.value.find(x => x.user_id === userStore.user?.id);
    if (!userMembership) return;

    deleteConfirmMsg.value = isRequesting ? 'Please confirm' : `Are you sure you want to leave ${group.value.name}? All of your leaderboard data will be erased.`;
    deleteConfirmTitle.value = isRequesting ? 'Cancel Join Request' : 'Leave Group';
    deleteConfirmText.value = isRequesting ? 'Confirm' : 'Leave';
    const confirmed = await removeMemberConfirm.value?.show();
    if (!confirmed) return;

    const { error: leaveError } = await leaveGroup(groupId.value, userMembership.id);
    if (leaveError) {
      error.value = leaveError.message || 'An error occurred while leaving group';
      return;
    }
    toast(isRequesting ? 'Join Request Cancelled' : 'Successfully left group.', {
      "type": "success",
      "position": "top-center"
    });
    router.push(`/groups`);
  }
}

const removeMember = async (member: GroupMember) => {
  const { error: removeError } = await removeMemberAction(member as any);
  if (removeError) {
    error.value = removeError.message || 'An error occurred while removing member';
  }
};

const openCreateMemberDialog = async() => {
  await createMemberDialog.value.show();
}

async function approveMember(member: GroupMember) {
  const { error: approveError } = await approveMemberAction(member as any, group.value.active_season_id);
  if (approveError) return;

  toast('Member Request Approved!', {
    "type": "success",
    "position": "top-center"
  });
}

async function rejectAllRequests() {
  for (const member of requestMembers.value) {
    await removeMember(member);
  }
}
// #endregion

function getScoringSystem(group) {
  if (group.exact_score_points == 3 && group.correct_result_points == 1 && group.incorrect_points == 0) {
    return `Classic (3 points for correct score, 1 point for correct result)`;
  } else {
    return `Custom (${group.exact_score_points} points for correct score, ${group.correct_result_points} for correct result and ${group.incorrect_points} for incorrect result)`;
  }
}
</script>

<style scoped>
/* Fade and slide-down effect */
.fade-slide-enter-active, .fade-slide-leave-active {
  transition: opacity 0.2s ease-out, transform 0.2s ease-out;
}

.fade-slide-enter-from, .fade-slide-leave-to {
  opacity: 0;
  transform: translateY(-10px);
}
</style>

