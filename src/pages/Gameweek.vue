<template>
    <LoadingScreen v-if="loading" />
    <DoesNotExist v-else-if="!gameweekExists" entity="gameweek" />
    <!-- Not in group message -->
    <div v-else-if="notInGroup" class="bg-red-100 p-4 rounded-md text-red-600">
      <p>You are not a member of this group.</p>
      <button @click="redirectToGroup" class="mt-2 px-4 py-2 bg-blue-600 text-white rounded-md">
        Go to Group
      </button>
    </div>

    <div class="h-full flex flex-col min-h-0" v-else-if="gameweek">
      <GroupMobileHeader v-if="isMobileNav">
          <template #actions>
            <GameweekActionItems 
              :gameweek="gameweek" 
              :isAdmin="isAdmin" 
              @toggleLock="changeGameWeekLockedStatus"
              @toggleActive="changeGameWeekActiveStatus"
              @deleteGameweek="deleteGameweek"
            />
          </template>
      </GroupMobileHeader>
      <TabbedPage>
        <template #header>
          <PageHeader>
            <template #header>
              <h2 class="text-2xl font-semibold">Gameweek {{ gameweek?.week_number }}</h2>
              <LockClosedIcon class="size-6 ms-1 me-1" v-if="gameweek?.is_locked" title="This gameweek is locked" />
              <!-- <div v-if="gameweek?.is_active" class="text-sm bg-blue-100 text-purple-800 px-3 py-1 rounded-full transition ms-2">
                Active
              </div> -->
              <div v-if="gameweek?.is_active" class="py-1" title="This gameweek is active">
                <StarIcon class="size-6 text-yellow-300" />
              </div>
            </template>
            <template #actionItems>
              <GameweekActionItems 
                v-if="!isMobileNav"
                :gameweek="gameweek" 
                :isAdmin="isAdmin" 
                @toggleLock="changeGameWeekLockedStatus"
                @toggleActive="changeGameWeekActiveStatus"
                @deleteGameweek="deleteGameweek"
              />
            </template>
            <!-- <template #details>
              <p class="text-lg">
                <span class="font-semibold">Deadline: </span>
                <DeadlineCountdown :deadline="new Date(gameweek?.deadline)" v-if="gameweek?.deadline" />
              </p>

              <DeadlineCard :deadline="gameweek?.deadline" v-if="gameweek?.deadline" />
            </template> -->
          </PageHeader>
        </template>
        <Tabs @tab-selected="handleTabSelected">
          <Tab header="Predictions">
            <!-- <CalendarWrapper /> -->
            <template v-if="gameweek?.is_finished">
              <GameweekWinnerCard 
                :username="gameweekWinner?.username"
                :totalPoints="gameweekWinner?.total_points"
                :isCurrentUser="userIsGameweekWinner"
                :weekNumber="gameweek?.week_number"
              />
              <RoundedContainer headerText="How did you do?" collapsable>
                <LoadingContainer v-if="!leaderboardLoaded" bgColor="none" />
                <div v-else class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                  <StatRow icon="📈" label="Position" :value="currentUserGameweekData?.position" />
                  <StatRow icon="🔥" label="Total Points" :value="currentUserGameweekData?.total_points" />
                  <StatRow icon="✅" label="Correct Results" :value="currentUserGameweekData?.total_correct_results" />
                  <StatRow icon="🎯" label="Correct Scores" :value="currentUserGameweekData?.total_correct_scores" />
                </div>
              </RoundedContainer>
            </template>
            <!-- Predictions -->
            <RoundedContainer>
              <div>
                <LoadingContainer v-if="!matchesLoaded" bgColor="none" />
                <template v-else-if="matches.length > 0">
                  <PredictionsCard 
                      :matches="matches"
                      :locked="gameweek?.is_locked || gameweek?.is_finished"
                      :totalPoints="userGameweekScore ?? null"
                      :includeSubmitBtn="!gameweek?.is_locked && !gameweek?.is_finished"
                      allowCollapse
                      header="Your Predictions"
                      :gameweekId="gameweekId"
                      :matchesClickable="gameweek?.is_locked"
                      :group-scoring="groupScoring"
                      showActualAndPredictedScores
                      :deadline="gameweek?.deadline"
                      :members="otherMembers"
                      :memberPredictions="memberPredictions"
                      @member-selected="onMemberSelected"
                  />
                </template>
                <p v-else class="text-gray-500">No predictions made for this gameweek yet.</p>
              </div>
            </RoundedContainer>
          </Tab>
          <Tab header="Matches">
            <RoundedContainer headerText="Match Results" collapsable>
              <template #headerContent>
                <div class="flex items-center" v-if="isAdmin">
                  <router-link :to="`/gameweek/${gameweekId}/add-matches`">
                    <AddBtn v-if="!gameweek?.is_locked && gameweek?.is_active" title="Add matches to gameweek" />
                  </router-link>
                  <template v-if="!gameweek?.is_finished">
                    <EditBtn v-if="!editMode" @begin-edit="editMode = true" title="Edit this gameweek" />
                    <CancelBtn v-else @cancelled="cancelEdit" title="Stop editing" />
                  </template>
                </div>
              </template>
                <LoadingContainer v-if="!matchesLoaded" bgColor="none" />
                <MatchesCard 
                    v-else-if="matches.length > 0"
                    :matches="matches"
                    :isAdmin="editMode && gameweek?.is_active && gameweek?.is_locked"
                    :canRemove="editMode && gameweek?.is_active && !gameweek?.is_locked"
                    :matchesClickable="gameweek?.is_locked && !editMode"
                    @match-removed="handleMatchRemoved" 
                  />
                <button v-if="matchesChanged && editMode" @click="saveScores" class="w-full bg-green-600 text-white py-2 rounded-md mt-4">
                  Save Scores
                </button>
            </RoundedContainer>
          </Tab>
          <Tab header="Leaderboard">
            <DataGrid 
                ref="leaderboardGridRef"
                :data="leaderboard" 
                hideVerticalLines 
                headerBgColor="rgb(22 163 74 /1)"
                :hideFilterRow="!isFiltering"
                :exportOptions="{
                    sheetTitle: 'Gameweek Leaderboard',
                    workBookTitle: `gameweek${gameweek?.week_number}_leaderboard`
                }"
                disableActiveCell
            >
                <template #cardHeader>
                    <div class="items-center flex py-6 ms-2">
                        <h3 class="text-xl font-semibold">Leaderboard</h3>
                        <FilterButton :filterActive="isFiltering" @onFilter="isFiltering = $event" />
                    </div>
                    <p v-if="leaderboardLastUpdated" class="text-gray-500 ms-2 mb-2">Last Updated: {{ DateUtils.toDateTime(leaderboardLastUpdated) }}</p>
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
                              :gameweekId="gameweekId"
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
            <!-- <RoundedContainer headerText="Potential Finishes">
              <PotentialFinishGrid 
                :scoringSystem="potentialFinishData.scoringSystem"
                :userPredictions="potentialFinishData.userPredictions"
              />
            </RoundedContainer> -->
          </Tab>
        </Tabs>
      </TabbedPage>
    </div>

    <DeleteConfirm ref="deleteConfirm" title="Delete Gameweek" message="Are you sure you want to delete this gameweek?" />
</template>
  
<script lang="ts">
import { getDataObjectById } from 'supabase-dataobject-core';
import { DO } from '../api/dataObjectStore';

const gameweekDs = getDataObjectById<any>(DO.gameweek)!;
const groupDs = getDataObjectById<any>(DO.group)!;
const myGameweekMatchesDs = getDataObjectById<any>(DO.myGameweekMatches)!;
const gameweekLeaderboardDs = getDataObjectById<any>(DO.gameweekLeaderboard)!;
const predictionsDs = getDataObjectById<any>(DO.predictions)!;
</script>

<script setup lang="ts">
import { ref, computed, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { userStore } from '../store/userStore';
import { LockClosedIcon, StarIcon } from "@heroicons/vue/24/solid";
import DateUtils from '../utils/dateUtils';
import LoadingScreen from "../components/LoadingScreen.vue";
import LoadingContainer from "../components/LoadingContainer.vue";
import PredictionsCard from '../components/PredictionsCard.vue';
import MatchesCard from '../components/MatchesCard.vue';
import DeleteConfirm from '../components/DeleteConfirm.vue';
import { toast } from "vue3-toastify";
import "vue3-toastify/dist/index.css";
import confetti from 'canvas-confetti';
import GameweekWinnerCard from '../components/GameweekWinnerCard.vue';
import RoundedContainer from '../components/UI/RoundedContainer.vue';
import Tabs from '../components/UI/Tabs.vue';
import Tab from '../components/UI/Tab.vue';
import DoesNotExist from '../components/DoesNotExist.vue';
import type { Gameweek, GroupScoring, GwLeaderboardEntry } from '../types';
import FilterButton from '../components/UI/FilterButton.vue';
import DataGrid from '../components/UI/grid/DataGrid.vue';
import GridCol from '../components/UI/grid/GridCol.vue';
import UsernameDisplay from '../components/UI/UsernameDisplay.vue';
import PageHeader from '../components/PageHeader.vue';
import TabbedPage from '../components/layout/TabbedPage.vue';
import { CancelBtn, EditBtn, AddBtn } from '../components/UI/buttons';
import StatRow from '../components/StatRow.vue';
import GroupMobileHeader from '../components/nav/GroupMobileHeader.vue';
import GameweekActionItems from '../components/UI/actionItems/Gameweek.vue';
import { useLayout } from '../shared';
import { ensureGroup, ensureScope, findGameweek, isScopeLoaded, scopeFor } from '../api/dataObjectStore';
import type { Scope } from '../api/dataObjectStore';
import { deleteGameweek as deleteGameweekAction, deleteMatches, saveMatchScores, updateGameweek } from '../api/actions';

const route = useRoute();
const router = useRouter();
const { isMobileNav } = useLayout();

const editMode = ref(false);
const deleteConfirm = ref(null);
const isFiltering = ref<boolean>(false);

const gameweekId = computed(() => String(route.params.id || route.query.id || ''));

// #region Loading
// The gameweek, its matches and its standings are requested together. For the active
// gameweek (e.g. coming from the group page) the matches and standings the group page
// already loaded are reused, so nothing but the gameweek record itself is fetched.
const matchesScope = ref<Scope>();
const leaderboardScope = ref<Scope>();

function load(force = false) {
  const id = gameweekId.value;
  if (!id) return;
  const known = findGameweek(id);
  matchesScope.value = scopeFor.gameweekMatches(id, known);
  leaderboardScope.value = scopeFor.gameweekLeaderboard(id, known);
  ensureScope(DO.gameweek, scopeFor.gameweek(id), force);
  ensureScope(DO.myGameweekMatches, matchesScope.value, force);
  ensureScope(DO.gameweekLeaderboard, leaderboardScope.value, force);
}

watch(gameweekId, () => { editMode.value = false; load(); }, { immediate: true });

const gameweekLoaded = computed(() => isScopeLoaded(DO.gameweek, scopeFor.gameweek(gameweekId.value).key));
const gameweek = computed<Gameweek | undefined>(() => gameweekLoaded.value ? gameweekDs.currentRecord : undefined);
const gameweekExists = computed(() => !gameweekLoaded.value || !!gameweek.value);

// The group (membership, admin rights, scoring) is needed too; for a gameweek of the
// group that was just visited it is already loaded.
watch(() => gameweek.value?.group_id, groupId => { if (groupId) ensureGroup(groupId); }, { immediate: true });
const groupLoaded = computed(() => !!gameweek.value && isScopeLoaded(DO.group, scopeFor.group(gameweek.value.group_id).key));
const group = computed(() => groupLoaded.value ? groupDs.currentRecord : undefined);

const loading = computed(() => !gameweekLoaded.value || (!!gameweek.value && !groupLoaded.value));
const matchesLoaded = computed(() => isScopeLoaded(DO.myGameweekMatches, matchesScope.value?.key));
const leaderboardLoaded = computed(() => isScopeLoaded(DO.gameweekLeaderboard, leaderboardScope.value?.key));
// #endregion

const notInGroup = computed(() => !!group.value && !group.value.iAmMember);
const isAdmin = computed(() => !!group.value?.iAmAdmin);

const groupScoring = computed<GroupScoring | undefined>(() => group.value
  ? {
      exact_score_points: group.value.exact_score_points,
      correct_result_points: group.value.correct_result_points,
      incorrect_points: group.value.incorrect_points
    }
  : undefined
);

const matches = computed(() => matchesLoaded.value
  ? myGameweekMatchesDs.data.filter(m => m.gameweek_id === gameweekId.value)
  : []
);

const leaderboard = computed<GwLeaderboardEntry[]>(() => leaderboardLoaded.value
  ? gameweekLeaderboardDs.data.filter(x => x.gameweek_id === gameweekId.value)
  : []
);

/** Other members in this gameweek's standings, to compare predictions with (locked gameweeks only). */
const otherMembers = computed(() => gameweek.value?.is_locked
  ? leaderboard.value
      .filter(x => x.user_id !== userStore.user?.id)
      .map(x => ({
        user_id: x.user_id,
        username: x.username,
        profile_picture_url: x.profile_picture_url,
        bg_colour: x.bg_colour,
      }))
  : []
);

// Everyone's predictions for the gameweek are only loaded once a member is picked to compare with.
const predictionsScope = computed(() => scopeFor.gameweekPredictions(gameweekId.value));
const memberPredictions = computed(() => isScopeLoaded(DO.predictions, predictionsScope.value.key)
  ? predictionsDs.data.filter(p => p.gameweek_id === gameweekId.value)
  : []
);

function onMemberSelected(userId: string | null) {
  if (userId) ensureScope(DO.predictions, predictionsScope.value);
}

const currentUserGameweekData = computed(() => leaderboard.value.find(x => x.user_id == userStore.user?.id));
const userGameweekScore = computed(() => currentUserGameweekData.value?.total_points);
const gameweekWinner = computed(() => leaderboard.value.find(x => x.position == 1));
const leaderboardLastUpdated = computed(() => {
  const updatedAt = leaderboard.value[0]?.updated_at;
  return updatedAt ? new Date(updatedAt) : null;
});

const userIsGameweekWinner = computed(() =>
  !!gameweek.value?.is_finished && gameweekWinner.value?.user_id === userStore.user?.id
);

// Celebrate (once per visit of a gameweek) when the current user won it.
const celebrated = new Set<string>();
watch(userIsGameweekWinner, (isWinner) => {
  if (isWinner && !celebrated.has(gameweekId.value)) {
    celebrated.add(gameweekId.value);
    triggerConfetti();
  }
}, { immediate: true });

const matchesChanged = computed(() => matches.value.some(m => m.hasChanges));

function handleTabSelected(index: number) {
  cancelEdit();
}

/** Leaves edit mode, discarding final scores that weren't saved. */
function cancelEdit() {
  editMode.value = false;
  for (const match of matches.value) {
    if (match.hasChanges) match.revert();
  }
}

async function changeGameWeekActiveStatus() {
  const { error } = await updateGameweek(gameweek.value!, { is_active: !gameweek.value!.is_active });
  if (error) return;
  toast("Gameweek active status changed.", {
    "type": "info",
    "position": "top-center"
  });
  // Whether this is the active gameweek decides which scopes hold its matches/standings
  // (the action already reloaded the gameweek and the group's active gameweek data).
  load();
}

async function changeGameWeekLockedStatus() {
  const { error } = await updateGameweek(gameweek.value!, { is_locked: !gameweek.value!.is_locked });
  if (error) return;
  toast("Gameweek locked status changed.", {
    "type": "info",
    "position": "top-center"
  });
  load();
}

const deleteGameweek = async () => {
  const confirmed = await deleteConfirm.value?.show();
  if (!confirmed) return;

  const groupId = gameweek.value!.group_id;
  const { error } = await deleteGameweekAction(gameweek.value!);
  if (error) return;
  router.push(`/group/${groupId}`);
};

async function saveScores() {
  const changed = matches.value.filter(m => !m.api_match_id && m.hasChanges);
  const { error } = await saveMatchScores(changed);
  if (error) {
    toast("An error occurred while saving the final scores.", {
      "type": "error",
      "position": "top-center"
    });
    return;
  }

  toast("Final scores have been saved!", {
    "type": "success",
    "position": "top-center"
  });
  editMode.value = false;
}

const handleMatchRemoved = async (matchId: string) => {
  await deleteMatches([matchId]);
}

const triggerConfetti = () => {
  confetti({
    particleCount: 1000,
    spread: 100,
    origin: { y: 0.6 }, // Adjust origin for better effect
  });
};

function redirectToGroup() {
  router.push(`/group/${gameweek.value?.group_id}`);
}
</script>
