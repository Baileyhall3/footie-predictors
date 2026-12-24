<template>
    <LoadingScreen v-if="loading" />
    <template v-else>
        <DoesNotExist v-if="!seasonExists" entity="season" />
        <div class="h-full flex flex-col min-h-0" v-else-if="season">
            <GroupMobileHeader v-if="isMobileNav">
                <template #actions>
                    <SeasonActionItems 
                        :season="season" 
                        :activeGameweek="activeGameweek" 
                        :isAdmin="isAdmin" 
                        @seasonEnded="endSeason"
                    />
                </template>
            </GroupMobileHeader>
            <TabbedPage>
                <template #header>
                    <PageHeader>
                        <template #header>
                            <h2 class="text-2xl font-semibold">{{ season?.name }}</h2>
                            <ActiveIcon v-if="season?.is_active" :size="6" />
                            <img v-if="season?.competition_emblem_url"
                                :src="season.competition_emblem_url"
                                alt="Competition Emblem"
                                :title="season.competition"
                                class="w-10 h-10 flex-shrink-0"
                            />
                            <!-- <div class="flex items-center gap-2">
                                <div v-if="season?.is_active" class="text-sm bg-purple-100 text-purple-800 px-3 py-1 rounded-full transition">
                                    Active
                                </div>
                            </div> -->
                        </template>

                        <template #actionItems>
                            <SeasonActionItems 
                                v-if="!isMobileNav"
                                :season="season" 
                                :activeGameweek="activeGameweek" 
                                :isAdmin="isAdmin" 
                                @seasonEnded="endSeason"
                            />
                        </template>

                        <template #details>
                            <div class="flex flex-col gap-4">
                                <div class="gap-8 flex">
                                    <!-- <div v-if="season?.competition_id" class="flex items-center gap-2 px-2 py-1 bg-gray-100 rounded-md border w-fit">
                                        <img v-if="season?.competition_emblem_url"
                                            :src="season.competition_emblem_url"
                                            alt="Competition Emblem"
                                            :title="season.competition"
                                            class="w-10 h-10 flex-shrink-0"
                                        />
                                        <span class="font-semibold">{{ season?.competition }}</span>
                                    </div> -->
                                    <div class="flex flex-col">
                                        <span class="opacity-75">Start&nbsp;Date</span>
                                        <span class="font-medium">
                                        {{ season?.start_date ? DateUtils.toShortDate(season.start_date) : 'TBD' }}
                                        </span>
                                    </div>
            
                                    <div class="flex flex-col">
                                        <span class="opacity-75">End&nbsp;Date</span>
                                        <span class="font-medium">
                                        {{ season?.end_date ? DateUtils.toShortDate(season.end_date) : '—' }}
                                        </span>
                                    </div>
                                </div>
                            </div>
                        </template>
                    </PageHeader>
                </template>

                <!-- 🛠️ -->
                <RoundedContainer v-if="!season?.start_date" class="mx-auto text-center">
                    <h1 class="text-7xl font-semibold mb-2">🛠️</h1>
                    <h2 class="text-xl font-semibold mb-2">Season does not have a start date yet</h2>
                    <template v-if="isAdmin">
                        <p class="text-gray-600 mb-6">Set up the season's first gameweek now to begin predicting!</p>
                        <router-link :to="`/group/${season?.group_id}/create-gameweek`">
                            <button class="px-6 py-2 bg-green-600 hover:bg-green-700 text-white font-semibold rounded-lg transition">
                                Create Gameweek
                            </button>
                        </router-link>
                    </template>
                    <p v-else class="text-gray-600 mb-6">Group owner must set a season start date before predictions can be made.</p>
                </RoundedContainer>
                <Tabs v-model="activeTabIndex" v-else>
                    <Tab header="Overview">
                        <template v-if="season?.is_finished && leaderboard && leaderboard.length > 0">
                            <GameweekWinnerCard 
                                :username="leaderboard[0].username"
                                :totalPoints="leaderboard[0].total_points"
                                :isCurrentUser="leaderboard[0].user_id === userStore.user?.id"
                                :seasonName="season.name"
                            />
                        </template>
                        <RoundedContainer headerText="End of Season" v-if="season?.is_finished && leaderboard && leaderboard.length > 0">
                            After {{ gameweeks.length }} gameweeks of trials and tribulations, our season has come to an end.
                            <br /><br />
                            👑 <strong>{{ leaderboard[0].username }}</strong> emerges as this season’s champion, racking up 
                            <strong>{{ leaderboard[0].total_points }}</strong> points and claiming victory in 
                            <strong>{{ leaderboard[0].gameweek_wins || 0 }}</strong> gameweeks!
                            <br /><br />
                            <template v-if="leaderboard[1]">
                                🥈 The runner-up, <strong>{{ leaderboard[1].username }}</strong>, fought valiantly, finishing just 
                                <strong>{{ leaderboard[0].total_points - leaderboard[1].total_points }}</strong> points behind.
                                <br /><br />
                            </template>
                            📈 To view your own stats and the end of season awards, go to the 
                            <span class="text-blue-600 hover:underline hover:cursor-pointer" @click="activeTabIndex = 3">Stats tab</span>.
                            <br /><br />
                            Thank you all for playing, predicting, and participating. Until next time — rest up, strategize, and get ready for the next season!
                        </RoundedContainer>
                        <RoundedContainer>
                            <LoadingContainer v-if="activeGameweek && !matchesLoaded" bgColor="none" />
                            <PredictionsCard
                                v-else-if="matches.length > 0"
                                :matches="matches"
                                :locked="activeGameweek?.is_locked"
                                :gameweekId="activeGameweek?.id"
                                header="Your Predictions"
                                showLockedIcon
                                allowCollapse
                                :matchesClickable="activeGameweek?.is_locked"
                                :totalPoints="activeGameweek?.is_locked ? totalPoints : null"
                                :group-scoring="groupScoring"
                                showActualAndPredictedScores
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
                    </Tab>
                    <Tab header="Gameweeks">
                        <GroupGameweeks 
                            :gameweeks="gameweeks" 
                            :groupId="season?.group_id" 
                            :isAdmin="isAdmin && season?.is_active" 
                            :hideCreateGameweeks="season?.is_finished || season?.competition_season_id"
                        />
                    </Tab>
                    <Tab header="Leaderboard">
                        <GroupLeaderboard 
                            :groupId="season?.group_id" 
                            :activeGameweekId="activeGameweek ? activeGameweek.id : null" 
                            :seasonId="season?.id" 
                            :winnerId="season?.winner_id"
                        />
                    </Tab>
                    <Tab header="Stats">
                        <CombinedGroupStats v-if="gameweeks.length > 0 && activeGameweek?.is_locked" :groupId="season?.group_id" :seasonId="season?.id" />
                        <RoundedContainer v-else>
                            <p class="text-gray-500 py-2">No stats data to show yet.</p>
                        </RoundedContainer>
                    </Tab>
                </Tabs>
            </TabbedPage>
        </div>
    </template>

    <DeleteConfirm ref="endSeasonConfirm" title="Please Confirm" message="Are you sure you want to end this season? This cannot be undone." confirmText="End Season" />
</template>

<script lang="ts">
import { getDataObjectById } from 'supabase-dataobject-core';
import { DO } from '../api/dataObjectStore';

const seasonDs = getDataObjectById<any>(DO.season)!;
const seasonGameweeksDs = getDataObjectById<any>(DO.seasonGameweeks)!;
const seasonLeaderboardDs = getDataObjectById<any>(DO.seasonLeaderboard)!;
const myGameweekMatchesDs = getDataObjectById<any>(DO.myGameweekMatches)!;
</script>

<script setup lang="ts">
import { ref, computed, watch } from 'vue';
import { useRoute } from "vue-router";
import Tabs from "../components/UI/Tabs.vue";
import Tab from "../components/UI/Tab.vue";
import LoadingScreen from '../components/LoadingScreen.vue';
import LoadingContainer from '../components/LoadingContainer.vue';
import DoesNotExist from "../components/DoesNotExist.vue";
import type { Season, Gameweek, GroupScoring } from '../types';
import PageHeader from '../components/PageHeader.vue';
import TabbedPage from '../components/layout/TabbedPage.vue';
import GroupGameweeks from '../components/GroupGameweeks.vue';
import DateUtils from '../utils/dateUtils';
import RoundedContainer from '../components/UI/RoundedContainer.vue';
import PredictionsCard from '../components/PredictionsCard.vue';
import { userStore } from "../store/userStore";
import CombinedGroupStats from './CombinedGroupStats.vue';
import GroupLeaderboard from './GroupLeaderboard.vue';
import DeleteConfirm from '../components/DeleteConfirm.vue';
import GameweekWinnerCard from '../components/GameweekWinnerCard.vue';
import ActiveIcon from '../components/UI/ActiveIcon.vue';
import SeasonActionItems from '../components/UI/actionItems/Season.vue';
import GroupMobileHeader from '../components/nav/GroupMobileHeader.vue';
import { useLayout } from '../shared';
import { ensureGroup, ensureScope, findSeason, isScopeLoaded, scopeFor } from '../api/dataObjectStore';
import { endSeason as endSeasonAction } from '../api/actions';

const route = useRoute();
const { isMobileNav } = useLayout();

const activeTabIndex = ref<number>(0);
const endSeasonConfirm = ref();

const seasonId = computed(() => String(route.params.id || route.query.id || ''));

// #region Loading
watch(seasonId, (id) => { if (id) ensureScope(DO.season, scopeFor.season(id)); }, { immediate: true });

const seasonLoaded = computed(() => isScopeLoaded(DO.season, scopeFor.season(seasonId.value).key));
const season = computed<Season | undefined>(() => seasonLoaded.value ? seasonDs.currentRecord : undefined);
const seasonExists = computed(() => !seasonLoaded.value || !!season.value);
const loading = computed(() => !seasonLoaded.value);

// Gameweeks and leaderboard can start as soon as the season's group is known; coming from
// the group page that is immediately (and for the active season they're already loaded).
const knownSeason = computed(() => season.value ?? findSeason(seasonId.value));
const seasonDataScope = computed(() => knownSeason.value
  ? scopeFor.seasonData(knownSeason.value.group_id, seasonId.value)
  : null
);

watch(seasonDataScope, (scope) => {
  if (!scope) return;
  ensureScope(DO.seasonGameweeks, scope);
  ensureScope(DO.seasonLeaderboard, scope);
}, { immediate: true });
watch(() => knownSeason.value?.group_id, groupId => { if (groupId) ensureGroup(groupId); }, { immediate: true });

const gameweeksLoaded = computed(() => isScopeLoaded(DO.seasonGameweeks, seasonDataScope.value?.key));
const leaderboardLoaded = computed(() => isScopeLoaded(DO.seasonLeaderboard, seasonDataScope.value?.key));
// #endregion

const groupScoring = computed<GroupScoring>(() => ({
  correct_result_points: season.value?.correct_result_points,
  exact_score_points: season.value?.exact_score_points,
  incorrect_points: season.value?.incorrect_points
}));

const isAdmin = computed(() => !!season.value && season.value.admin_id === userStore.user?.id);

const gameweeks = computed<Gameweek[]>(() => gameweeksLoaded.value
  ? [...seasonGameweeksDs.data].sort((a, b) => b.week_number - a.week_number)
  : []
);
const activeGameweek = computed(() => gameweeks.value.find(x => x.is_active));

const leaderboard = computed(() => leaderboardLoaded.value ? seasonLeaderboardDs.data : []);

// My predictions for the season's active gameweek (shared with the group/gameweek pages).
const matchesScope = computed(() => activeGameweek.value
  ? scopeFor.gameweekMatches(activeGameweek.value.id, activeGameweek.value)
  : null
);
watch(matchesScope, scope => { if (scope) ensureScope(DO.myGameweekMatches, scope); }, { immediate: true });
const matchesLoaded = computed(() => isScopeLoaded(DO.myGameweekMatches, matchesScope.value?.key));

const matches = computed(() => matchesLoaded.value
  ? myGameweekMatchesDs.data.filter(m => m.gameweek_id === activeGameweek.value?.id)
  : []
);
const totalPoints = computed(() => matches.value[0]?.my_gameweek_points ?? 0);

async function endSeason() {
  const confirmed = await endSeasonConfirm.value?.show();
  if (!confirmed || !season.value) return;
  await endSeasonAction(season.value.id, season.value.group_id);
}
</script>
