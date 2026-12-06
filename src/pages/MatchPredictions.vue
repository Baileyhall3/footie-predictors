<template>
    <DoesNotExist v-if="!matchExists && !loading" entity="match"/>
    <LoadingScreen v-else-if="loading" />
    <template v-else>
        <div v-if="!error && !loading && matchExists" class="flex flex-col h-full">
          <GroupMobileHeader v-if="isMobileNav">
            <template #actions>
              <MatchPredictionsActionItems :groupId="gameweek?.group_id" />
            </template>
          </GroupMobileHeader>
          <PageHeader>
              <template #header>
                  <router-link :to="`/gameweek/${gameweek?.id}`" class="hover:underline">
                      <h2 class="text-2xl font-bold truncate">
                          Gameweek {{ gameweek?.week_number }}
                      </h2>
                  </router-link> 
              </template>
              <template #actionItems>
                <template v-if="!isMobileNav">
                  <MatchPredictionsActionItems :groupId="gameweek?.group_id" />
                </template>
              </template>
              <template #details>
                  <p class="text-gray-500">Match Predictions</p>
              </template>
          </PageHeader>

          <div class="mt-8">
            <ScoreCard2 
                :matches="[match]"
                oneMatchPerRow
                notPrediction
                :topMargin="0"
                homeCrestField="home_team_crest"
                awayCrestField="away_team_crest"
            >
            <div class="mt-6 space-y-2 text-center text-gray-700">
                <template v-if="matchIsFinished">
                  <div class="items-center flex justify-center">
                    <p class="text-md font-semibold text-green-600">
                      ✅ {{ correctScoreCount }} {{ correctScoreCount === 1 ? 'user' : 'users' }} got the exact score!
                    </p>
                    <button type="button" @click="toggleCorrectScores()" class="ms-2 text-green-600">
                      <EyeIconSolid class="size-6" v-if="correctScoresOnly" />
                      <EyeIcon class="size-6" v-else />
                    </button>
                  </div>
                  <div class="items-center flex justify-center">
                    <p class="text-md font-medium">
                    🎯 {{ ((correctResultCount / groupMembersLength) * 100).toFixed(0) }}% predicted the correct result.
                    </p>
                  </div>
                  <div class="items-center flex justify-center" v-if="userMatchPrediction">
                    <p class="text-md font-medium">
                      <span :class="getPredictionColor(userMatchPrediction)">
                      🔮 {{ userMatchPrediction?.predicted_home_score }}-{{ userMatchPrediction?.predicted_away_score }} was your prediction.
                      </span>
                    </p>
                  </div>
                </template>
                <p v-if="mostCommonPrediction" class="text-md mt-4 font-medium">
                💡 <span class="font-bold">{{ mostCommonPrediction }}</span> {{ matchIsFinished ? ' was ' : ' is ' }} the most popular prediction.
                </p>
            </div>
            </ScoreCard2>
          </div>

          <DataGrid 
              ref="matchPredictionsGridRef"
              :data="gridPredictionsData" 
              hideVerticalLines 
              headerBgColor="rgb(243 244 246 / 1)"
              headerTextColor="black"
              :hideFilterRow="hideGridFilterRow"
              class="mb-8"
              disableActiveCell
          >
              <template #cardHeader>
                  <div class="items-center flex py-6 ms-2">
                      <h3 class="text-xl font-semibold">Predictions</h3>
                      <button type="button" @click="hideGridFilterRow = !hideGridFilterRow">
                          <FunnelIcon v-if="!hideGridFilterRow" class="size-5 ms-2" />
                          <FunnelIconOutline v-else class="size-5 ms-2"  />
                      </button>
                      <Lookup
                          class="ms-2" 
                          displayText="Showing: " 
                          :data="optionsLkp" 
                          :displayValue="currentOption?.name"
                          @item-selected="setCurrentOption" 
                      />
                      <!-- TODO: Add 'correct score' -->
                  </div>
              </template>
              <template #columns="{ row }">
                  <GridCol field="username" colName="Username" width="220px">
                      <template #display="{ row }">
                          <UsernameDisplay :user="row" :currentUserId="userStore.user?.id" />
                      </template>
                  </GridCol>
                  <GridCol field="predicted_home_score" colName="H" width="60px" colTitle="Predicted Home Score" type="number" alignContent="center">
                    <template #headercontent>
                      <div class="flex items-center gap-2 min-w-0">
                          <div class="truncate text-sm font-medium min-w-0">
                              H
                          </div>
                          <img
                              :src="match?.home_team_crest ?? '/images/default_club_badge.png'"
                              alt="Home Team"
                              class="w-6 h-6 flex-shrink-0"
                          />
                      </div>
                    </template>
                    <template #display="{ row }">
                      <div class="justify-end flex me-2"> <!-- TODO: Check why styling does not get applied-->
                        <span class="text-md font-bold" 
                            :class="getPredictionColor(row)">
                            {{ row.predicted_home_score }}
                        </span>
                      </div>
                    </template>
                  </GridCol>
                  <GridCol field="predicted_away_score" colName="A" width="60px" colTitle="Predicted Away Score" type="number" alignContent="center">
                    <template #headercontent>
                      <div class="flex items-center gap-2 min-w-0">
                        <img
                            :src="match?.away_team_crest ?? '/images/default_club_badge.png'"
                            alt="Home Team"
                            class="w-6 h-6 flex-shrink-0"
                        />
                        <div class="truncate text-sm font-medium min-w-0">
                            A
                        </div>
                      </div>
                    </template>
                    <template #display="{ row }">
                      <div class="justify-start flex ms-2">
                        <span class="text-md font-bold" 
                            :class="getPredictionColor(row)">
                            {{ row.predicted_away_score }}
                        </span>
                      </div>
                    </template>
                  </GridCol>
              </template>
          </DataGrid>
  
          <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            <ScoreCard2
                v-for="userPred in gridPredictionsData" :key="userPred.id"
                :matches="[userPred]"
                disableTimeHeader
                oneMatchPerRow
            >
              <template #header>
                <h3 class="text-xl font-semibold justify-center">
                  {{ userPred.username }}
                  <span v-if="userPred.username === myProfileDs.currentRecord?.username" class="text-sm bg-green-100 text-green-800 px-2 py-0.5 rounded-full">You</span>
                </h3>
              </template>
            </ScoreCard2>
          </div>
        </div>
      </template>
</template>

<script lang="ts">
import { getDataObjectById } from 'supabase-dataobject-core';
import { DO } from '../api/dataObjectStore';

const matchDs = getDataObjectById<any>(DO.match)!;
const predictionsDs = getDataObjectById<any>(DO.predictions)!;
const myProfileDs = getDataObjectById<any>(DO.myProfile)!;
</script>

<script setup lang="ts">
import { ref, computed, watch } from 'vue';
import { useRoute } from 'vue-router';
import { userStore } from '../store/userStore';
import LoadingScreen from '../components/LoadingScreen.vue';
import { EyeIcon, FunnelIcon as FunnelIconOutline } from "@heroicons/vue/24/outline";
import { EyeIcon as EyeIconSolid, FunnelIcon } from "@heroicons/vue/24/solid";
import DataGrid from '../components/UI/grid/DataGrid.vue';
import GridCol from '../components/UI/grid/GridCol.vue';
import UsernameDisplay from '../components/UI/UsernameDisplay.vue';
import type { Prediction } from '../types';
import ScoreCard2 from '../components/ScoreCard2.vue';
import { getPredictionColor } from '../utils/sharedFunctions';
import Lookup from '../components/UI/Lookup.vue';
import type { LookupOption } from '../components/UI/Lookup.vue';
import PageHeader from '../components/PageHeader.vue';
import DoesNotExist from '../components/DoesNotExist.vue';
import GroupMobileHeader from '../components/nav/GroupMobileHeader.vue';
import { useLayout } from '../shared';
import MatchPredictionsActionItems from '../components/UI/actionItems/MatchPredictions.vue';
import { ensureGroup, ensureScope, isScopeLoaded, scopeFor } from '../api/dataObjectStore';

const route = useRoute();
const { isMobileNav } = useLayout();

const error = ref<string>();
const searchString = ref<string>('');
const correctScoresOnly = ref<boolean>(false);
const hideGridFilterRow = ref<boolean>(true);
const currentOption = ref<LookupOption | null>();
const optionsLkp = ref<Array<LookupOption>>([
  { id: 0, name: "Home Win", selected: false },
  { id: 1, name: "Away Win", selected: false },
  { id: 2, name: "Draw", selected: false },
]);

const matchId = computed(() => String(route.params.id || route.query.id || ''));

// The match (with my prediction) and everyone's predictions for it, together.
watch(matchId, (id) => {
  if (!id) return;
  ensureScope(DO.match, scopeFor.match(id));
  ensureScope(DO.predictions, scopeFor.matchPredictions(id));
}, { immediate: true });

const matchLoaded = computed(() => isScopeLoaded(DO.match, scopeFor.match(matchId.value).key));
const predictionsLoaded = computed(() => isScopeLoaded(DO.predictions, scopeFor.matchPredictions(matchId.value).key));
const loading = computed(() => !matchLoaded.value || !predictionsLoaded.value);

const match = computed(() => matchLoaded.value ? matchDs.currentRecord : undefined);
const matchExists = computed(() => !matchLoaded.value || !!match.value);
const gameweek = computed(() => match.value
  ? { id: match.value.gameweek_id, week_number: match.value.week_number, group_id: match.value.group_id }
  : undefined
);

// Prefetch the group for the back navigation / action items.
watch(() => match.value?.group_id, groupId => { if (groupId) ensureGroup(groupId); });

const matchIsFinished = computed(() => match.value?.final_home_score != null && match.value?.final_away_score != null);

const originalPredictionsData = computed<Prediction[]>(() => predictionsLoaded.value ? predictionsDs.data : []);
const groupMembersLength = computed(() => originalPredictionsData.value.length);
const userMatchPrediction = computed(() => originalPredictionsData.value.find(x => x.user_id === userStore.user?.id));

const outcome = (home: number, away: number) => home > away ? 'home' : away > home ? 'away' : 'draw';

const correctScoreCount = computed(() => originalPredictionsData.value.filter(p =>
  p.predicted_home_score === p.final_home_score && p.predicted_away_score === p.final_away_score
).length);

const correctResultCount = computed(() => originalPredictionsData.value.filter(p =>
  outcome(p.predicted_home_score, p.predicted_away_score) === outcome(p.final_home_score, p.final_away_score)
).length);

const mostCommonPrediction = computed(() => {
  const freqMap: Record<string, number> = {};
  for (const p of originalPredictionsData.value) {
    const key = `${p.predicted_home_score}-${p.predicted_away_score}`;
    freqMap[key] = (freqMap[key] || 0) + 1;
  }
  const sorted = Object.entries(freqMap).sort((a, b) => b[1] - a[1]);
  return sorted.length > 0 ? sorted[0][0] : null;
});

/** Predictions shown in the grid / list after the search, "correct scores" and outcome filters. */
const gridPredictionsData = computed(() => {
  let list = originalPredictionsData.value;

  const query = searchString.value.trim().toLowerCase();
  if (query) {
    list = list.filter(x => x.username.toLowerCase().includes(query));
  }
  if (correctScoresOnly.value) {
    list = list.filter(x =>
      x.predicted_home_score === match.value?.final_home_score &&
      x.predicted_away_score === match.value?.final_away_score
    );
  }
  switch (currentOption.value?.name) {
    case "Home Win":
      list = list.filter(x => x.predicted_home_score > x.predicted_away_score);
      break;
    case "Away Win":
      list = list.filter(x => x.predicted_home_score < x.predicted_away_score);
      break;
    case "Draw":
      list = list.filter(x => x.predicted_home_score === x.predicted_away_score);
      break;
  }
  return list;
});

function toggleCorrectScores() {
  correctScoresOnly.value = !correctScoresOnly.value;
}

function handleSearchQuery(searchQuery: string) {
  searchString.value = searchQuery;
}

function setCurrentOption(option: LookupOption | null) {
  currentOption.value = option;
}
</script>
