<template>
    <div class="bg-white shadow rounded-xl p-6 mb-8">
        <slot name="header"></slot>
        <div class="flex justify-between items-center mb-4" v-if="props.header && !slots.header">
            <div class="items-center flex">
                <slot name="filter"></slot>
                <h3 class="text-xl font-semibold">
                    <router-link v-if="props.headerLink" :to="props.headerLink" class="hover:text-blue-600">
                        {{ props.header }}
                    </router-link>
                    <template v-else>{{ props.header }}</template>
                </h3>
                <LockClosedIcon class="size-5 ms-2" v-if="props.locked && props.showLockedIcon" />
                <button type="button" @click="toggleMatchesCollapse" v-if="props.allowCollapse">
                    <ChevronDownIcon v-if="!matchesCollapsed" class="size-5 ms-2 transition-transform duration-300"  />
                    <ChevronUpIcon v-else class="size-5 ms-2 transition-transform duration-300" />
                </button>
            </div>
            <slot name="headerActionItems"></slot>
            <h3 class="text-lg" v-if="props.totalPoints !== null && props.totalPoints !== undefined">
                <span class="font-semibold text-green-500">{{ props.totalPoints }}pts</span>
            </h3>
        </div>
        <TransitionGroup name="scores" tag="div">
            <template v-if="(!matchesCollapsed && props.allowCollapse) || !props.allowCollapse">
                <MatchDay
                    v-for="(matchGroup, day) in groupedMatches"
                    :key="day"
                    :class="'mt-' + props.topMargin"
                    :label="props.disableTimeHeader ? undefined : String(day)"
                    :points="dayPoints(matchGroup)"
                    :oneMatchPerRow="props.oneMatchPerRow"
                >
                    <MatchTile
                        v-for="match in matchGroup"
                        :key="match.match_id"
                        :to="props.matchesClickable ? `/match/${match.match_id}` : undefined"
                        :homeTeam="match.home_team"
                        :awayTeam="match.away_team"
                        :homeCrest="match[props.homeCrestField]"
                        :awayCrest="match[props.awayCrestField]"
                    >
                        <template #score>
                            <HomeAndAwayScore
                                v-if="props.notPrediction"
                                :homeScore="match.final_home_score"
                                :awayScore="match.final_away_score"
                            />
                            <HomeAndAwayScore
                                v-else
                                :homeScore="match.predicted_home_score"
                                :awayScore="match.predicted_away_score"
                                :class="getPredictionColor(match)"
                            />
                        </template>

                        <template #detail>
                            <div class="text-gray-500 text-sm text-center">
                                <template v-if="!props.disableMatchTime">{{ DateUtils.toTime(match.match_time) }}</template>
                            </div>
                        </template>

                        <template #points>
                            <div
                                v-if="props.groupScoring"
                                class="text-right text-sm font-semibold"
                                :class="getPredictionColor(match)"
                            >
                                {{ formatPoints(matchPoints(match)) }}
                            </div>
                        </template>
                    </MatchTile>
                </MatchDay>

                <div v-if="!props.matches.length && slots.empty" key="empty">
                    <slot name="empty"></slot>
                </div>

                <router-link
                    :to="`/gameweek-predictions/${props.gameweekId}`"
                    v-if="props.locked && props.gameweekId && !slots.headerActionItems"
                    class="mt-6 w-full flex items-center justify-center
                        py-2 border border-gray-200 rounded-md
                        text-sm font-medium text-gray-600
                        hover:bg-gray-50 hover:text-blue-600 transition"
                >
                    View all predictions
                    <ChevronRightIcon class="size-4 ml-1" />
                </router-link>
            </template>
        </TransitionGroup>
        <slot></slot>
    </div>
</template>

<script setup lang="ts">
import { computed, ref, useSlots } from 'vue';
import DateUtils from '../utils/dateUtils';
import { LockClosedIcon, ChevronDownIcon, ChevronUpIcon, ChevronRightIcon } from "@heroicons/vue/24/solid";
import { GroupScoring, Prediction } from '../types';
import { formatPoints, getPredictionColor, getPredictionPoints } from '../utils/sharedFunctions';
import HomeAndAwayScore from './UI/scoreCard/HomeAndAwayScore.vue';
import MatchDay from './UI/scoreCard/MatchDay.vue';
import MatchTile from './UI/scoreCard/MatchTile.vue';

export interface EditedPrediction {
    matchId: string, 
    field: string, 
    value: number
}

export interface IProps {
    matches: Prediction[];
    locked?: boolean;
    totalPoints?: number
    topMargin?: number;
    header?: string;
    /** Makes the header text a link. */
    headerLink?: string;
    allowCollapse?: boolean;
    showLockedIcon?: boolean;
    oneMatchPerRow?: boolean;
    gameweekId?: string;
    matchesClickable?: boolean
    disableTimeHeader?: boolean
    disableMatchTime?: boolean
    includeSubmitBtn?: boolean
    notPrediction?: boolean
    homeCrestField?: string
    awayCrestField?: string;
    groupScoring?: GroupScoring
}

const props = withDefaults(defineProps<IProps>(), { 
    locked: false, 
    topMargin: 6,
    homeCrestField: 'home_crest_url',
    awayCrestField: 'away_crest_url'
});
const slots = useSlots();
const emit = defineEmits<{
    (e: 'prediction-updated', editedPrediction: EditedPrediction): void,
    (e: 'predictions-submitted'): void,
}>();

const predictionsChanged = ref<boolean>(false);
const matchesCollapsed = ref<boolean>(false);
const isSubmitting = ref<boolean>(false);

const groupedMatches = computed(() => {
    const groups: Record<string, Prediction[]> = {}

    for (const match of props.matches) {
        if (!match.match_time) continue

        const date = DateUtils.toShortDayMonth(match.match_time, true);

        if (!groups[date]) {
            groups[date] = []
        }

        groups[date].push(match)
    }

    return groups;
});

// const allPredictionsSubmitted = computed(() => {
//     return props.matches.length > 0 && props.matches.every(match => {
//         const prediction = props.predictions[match.id];
//         return prediction?.predicted_home_score !== '' && prediction?.predicted_away_score !== '';
//     });
// });

const toggleMatchesCollapse = () => {
    matchesCollapsed.value = !matchesCollapsed.value;
}

const matchPoints = (match: Prediction) =>
    getPredictionPoints(match, match.predicted_home_score, match.predicted_away_score, props.groupScoring);

const dayPoints = (matches: Prediction[]) => matches.reduce((total, match) => total + (matchPoints(match) ?? 0), 0);

// Emit event when prediction changes
const updatePrediction = (match: any, field: string, increment: number) => {
    const currentScore = Number(match[field]) || 0; // Ensure it's a number
    const newScore = Math.max(0, currentScore + increment); // Prevent negative values
    match[field] = newScore;
    predictionsChanged.value = true;
    emit("prediction-updated", { matchId: match.id, field, value: newScore });
};

// Emit event when user submits predictions
const submitPredictions = () => {
    if (isSubmitting.value) return;

    isSubmitting.value = true;
    predictionsChanged.value = false;
    emit("predictions-submitted");

    setTimeout(() => {
        isSubmitting.value = false;
    }, 1500);
}
</script>

<style scoped>

.scores-enter-active,
.scores-leave-active {
  transition: all 0.2s ease;
}
.scores-enter-from,
.scores-leave-to {
  opacity: 0;
  transform: translateY(8px);
}

</style>