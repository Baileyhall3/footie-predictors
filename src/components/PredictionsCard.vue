<template>
    <div class="flex justify-between items-center" v-if="props.header || $slots.header" :class="{ 'mb-4' : !matchesCollapsed }">
        <div class="items-center flex">
            <slot name="header"></slot>
            <h3 class="text-xl font-semibold" v-if="!$slots.header">{{ props.header }}</h3>
            <LockClosedIcon class="size-5 ms-2" v-if="props.locked && props.showLockedIcon" title="Gameweek is locked" />
            <button
                v-if="props.showActualAndPredictedScores && hasMatches && props.locked"
                @click="showPredictions = !showPredictions"
                :title="showPredictions ? 'Show match times' : 'Show predictions'"
                class="ms-2 text-muted hover:text-primary transition"
            >
                <Transition name="icon-fade" mode="out-in">
                    <ClockIcon v-if="showPredictions" key="target" class="size-5" />
                    <TargetIcon v-else class="size-5" />
                </Transition>
            </button>
            <button type="button" @click="matchesCollapsed = !matchesCollapsed" v-if="props.allowCollapse">
                <ChevronDownIcon v-if="!matchesCollapsed" class="size-5 ms-2 transition-transform duration-300"  />
                <ChevronUpIcon v-else class="size-5 ms-2 transition-transform duration-300" />
            </button>
        </div>
        <h3 class="text-lg" v-if="(props.totalPoints !== null && props.totalPoints !== undefined && props.locked)">
            <span class="font-semibold text-green-500">{{ props.totalPoints }}pts</span>
        </h3>
    </div>

    <TransitionGroup name="scores" tag="div">
        <template v-if="!matchesCollapsed || !props.allowCollapse">

            <DeadlineCard :deadline="props.deadline" v-if="props.deadline && !props.locked" />

            <div v-for="(day, dayLabel) in groupedMatches" :key="dayLabel" :class="'mt-' + props.topMargin">
                <div class="flex justify-between">
                    <h3 class="text-lg" v-if="!props.disableTimeHeader">
                        {{ dayLabel }}
                    </h3>
                    <span :class="getPointsColor(day.totalPoints)" class="font-semibold" v-if="day.totalPoints">
                        +{{ day.totalPoints }}pts
                    </span>
                </div>

                <div :class="{ 'grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4' : !props.oneMatchPerRow }">
                    <component
                        :is="props.matchesClickable ? 'router-link' : 'div'"
                        :to="props.matchesClickable ? `/match/${match.id}` : undefined"
                        :key="match.id"
                        class="flex flex-col items-center py-2 bg-gray-100 border border-gray-150 mt-2 rounded-md px-2"
                        v-for="match in day.matches"
                    >
                        <div class="grid grid-cols-[43%_14%_43%] w-full items-center justify-center">
                            <div class="flex items-center space-x-2 justify-end">
                                <div class="flex items-center gap-2 min-w-0">
                                    <div class="truncate text-m  min-w-0" >
                                        {{ match.home_team }}
                                    </div>
                                    <img
                                        :src="match.home_team_crest ?? '/images/default_club_badge.png'"
                                        alt="Home Team"
                                        class="w-6 h-6 flex-shrink-0"
                                    />
                                </div>
                            </div>

                            <HomeAndAwayScore
                                :homeScore="showFinalScores(match) ? match.final_home_score : predictedHome(match) ?? '-'"
                                :awayScore="showFinalScores(match) ? match.final_away_score : predictedAway(match) ?? '-'"
                                :class="!showPredictions ? getPredictionColor(match) : ''"
                            />

                            <div class="flex items-center space-x-2 justify-start">
                                <div class="flex items-center gap-2 min-w-0">
                                    <img
                                        :src="match.away_team_crest ?? '/images/default_club_badge.png'"
                                        alt="Away Team"
                                        class="w-6 h-6 flex-shrink-0"
                                    />
                                    <div class="truncate text-m min-w-0">
                                        {{ match.away_team }}
                                    </div>
                                </div>
                            </div>
                        </div>

                        <!-- Match Time / Prediction scores -->
                        <div class="grid grid-cols-[43%_14%_43%] w-full items-center mt-1" style="min-height: 1.5rem;">
                            <div></div>
                            <Transition name="fade-slide" mode="out-in">
                                <div
                                    :key="String(showFinalScores(match))"
                                    class="flex justify-center"
                                >
                                    <HomeAndAwayScore
                                        v-if="showFinalScores(match)"
                                        :homeScore="predictedHome(match)"
                                        :awayScore="predictedAway(match)"
                                        :class="getPredictionColor(match)"
                                    />
                                    <div v-else-if="!props.disableMatchTime" class="text-gray-500 text-sm text-center">
                                        {{ DateUtils.toTime(match.match_time) }}
                                    </div>
                                </div>
                            </Transition>
                            <div
                                v-if="props.groupScoring"
                                class="text-right text-sm font-semibold"
                                :class="getPredictionColor(match)"
                            >
                                <template v-if="matchPoints(match) !== null">
                                    {{ matchPoints(match)! > 0 ? `+${matchPoints(match)}` : matchPoints(match) }}
                                </template>
                            </div>
                        </div>

                        <div class="justify-between flex gap-8 h-5" v-if="isEditable(match)">
                            <div class="flex rounded overflow-hidden items-center flex-start">
                                <button @click.prevent="changePrediction(match, 'predicted_home_score', -1)" class="bg-gray-400 text-white px-2 py-0.5">-</button>
                                <button @click.prevent="changePrediction(match, 'predicted_home_score', 1)" class="bg-blue-500 text-white px-2 py-0.5">+</button>
                            </div>
                            <div class="flex rounded overflow-hidden items-center">
                                <button @click.prevent="changePrediction(match, 'predicted_away_score', -1)" class="bg-gray-400 text-white px-2 py-1">-</button>
                                <button @click.prevent="changePrediction(match, 'predicted_away_score', 1)" class="bg-blue-500 text-white px-2 py-1">+</button>
                            </div>
                        </div>
                    </component>
                </div>
            </div>

            <template v-if="props.includeSubmitBtn && !props.locked && editableMatches.length > 0">
                <button
                    @click="!predictionsSaved && submit()"
                    class="w-full py-2 rounded-md mt-6 flex items-center justify-center transition-colors"
                    :class="predictionsSaved
                        ? 'bg-white ring-2 ring-green-400 text-black'
                        : 'bg-green-600 text-white'"
                    :disabled="isSubmitting || predictionsSaved"
                >
                    <template v-if="predictionsSaved">
                        Predictions Saved
                        <Check class="ml-2 size-5 text-green-500" />
                    </template>
                    <template v-else>
                        Submit Predictions
                    </template>
                </button>
            </template>

            <router-link
                :to="`/gameweek-predictions/${props.gameweekId}`"
                v-if="props.locked && props.gameweekId"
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
</template>

<script setup lang="ts">
/**
 * Shows a gameweek's matches with the current user's predictions and lets them edit
 * and submit those predictions.
 *
 * `matches` are records of the myGameweekMatches data object (my_gameweek_matches_view:
 * one row per match, id = match id, with the user's prediction or nulls). Editing a
 * score assigns it on the record itself, so the data object tracks it as a pending
 * change: `record.hasChanges` drives the "Submit" / "Saved" button, and every card
 * showing the same records (e.g. two tabs) stays in sync without events.
 * Submitting sends them through the upsert_predictions RPC and reloads the records.
 */
import { computed, ref } from 'vue';
import DateUtils from '../utils/dateUtils';
import { LockClosedIcon, ChevronDownIcon, ChevronUpIcon, ChevronRightIcon } from "@heroicons/vue/24/solid";
import { TargetIcon, ClockIcon, Check } from 'lucide-vue-next';
import { toast } from "vue3-toastify";
import "vue3-toastify/dist/index.css";
import HomeAndAwayScore from './UI/scoreCard/HomeAndAwayScore.vue';
import DeadlineCard from './UI/DeadlineCard.vue';
import type { GroupScoring } from '../types';
import { submitPredictions } from '../api/actions';

export interface MyGameweekMatch {
    id: string;
    home_team: string;
    away_team: string;
    home_team_crest: string | null;
    away_team_crest: string | null;
    match_time: string;
    final_home_score: number | null;
    final_away_score: number | null;
    prediction_id: string | null;
    predicted_home_score: number | null;
    predicted_away_score: number | null;
    hasChanges?: boolean;
}

export interface IProps {
    matches: MyGameweekMatch[];
    locked?: boolean;
    totalPoints?: number | null;
    topMargin?: number;
    includeSubmitBtn?: boolean;
    header?: string;
    allowCollapse?: boolean;
    showLockedIcon?: boolean;
    oneMatchPerRow?: boolean;
    gameweekId?: string;
    matchesClickable?: boolean;
    disableTimeHeader?: boolean;
    disableMatchTime?: boolean;
    groupScoring?: GroupScoring;
    showActualAndPredictedScores?: boolean;
    deadline?: Date | string;
    /** Show a missing prediction for an unfinished match as 0-0 (editable default). */
    defaultMissingToZero?: boolean;
}

const props = withDefaults(defineProps<IProps>(), {
    locked: false,
    topMargin: 6,
    includeSubmitBtn: true,
    defaultMissingToZero: true,
});
const emit = defineEmits<{ (e: 'predictions-submitted'): void }>();

const matchesCollapsed = ref(false);
const isSubmitting = ref(false);
const showPredictions = ref(false);

const hasMatches = computed(() => props.matches.length > 0);

const isFinished = (match: MyGameweekMatch) =>
    match.final_home_score !== null && match.final_away_score !== null;

/** Unfinished matches without a prediction default to 0-0, as before. */
const missing = (match: MyGameweekMatch) =>
    props.defaultMissingToZero && !isFinished(match) ? 0 : undefined;
const predictedHome = (match: MyGameweekMatch) => match.predicted_home_score ?? missing(match);
const predictedAway = (match: MyGameweekMatch) => match.predicted_away_score ?? missing(match);

const showFinalScores = (match: MyGameweekMatch) =>
    !!props.showActualAndPredictedScores && isFinished(match) && showPredictions.value;

const isEditable = (match: MyGameweekMatch) => !props.locked && !isFinished(match);

const editableMatches = computed(() => props.matches.filter(isEditable));

/** Saved = nothing edited since loading, and every open match has a stored prediction. */
const predictionsSaved = computed(() =>
    editableMatches.value.every(m => !m.hasChanges && m.prediction_id)
);

function changePrediction(match: MyGameweekMatch, field: 'predicted_home_score' | 'predicted_away_score', increment: number) {
    const current = Number(field === 'predicted_home_score' ? predictedHome(match) : predictedAway(match)) || 0;
    match[field] = Math.max(0, current + increment);
}

async function submit() {
    if (isSubmitting.value) return;
    isSubmitting.value = true;
    try {
        const { error } = await submitPredictions(editableMatches.value.map(match => ({
            match_id: match.id,
            predicted_home_score: predictedHome(match) ?? 0,
            predicted_away_score: predictedAway(match) ?? 0,
        })));
        if (error) {
            toast("An error occurred while submitting your predictions.", { "type": "error", "position": "top-center" });
            return;
        }
        toast("Your predictions have been saved!", { "type": "success", "position": "top-center" });
        emit('predictions-submitted');
    } finally {
        isSubmitting.value = false;
    }
}

function matchPoints(match: MyGameweekMatch): number | null {
    const home = predictedHome(match);
    const away = predictedAway(match);
    if (!props.groupScoring || !isFinished(match) || home === undefined || away === undefined) return null;

    const actualHome = match.final_home_score!;
    const actualAway = match.final_away_score!;
    if (home === actualHome && away === actualAway) {
        return props.groupScoring.exact_score_points;
    }
    if (outcome(home, away) === outcome(actualHome, actualAway)) {
        return props.groupScoring.correct_result_points;
    }
    return props.groupScoring.incorrect_points ? -props.groupScoring.incorrect_points : 0;
}

const outcome = (home: number, away: number) => home > away ? 'home' : away > home ? 'away' : 'draw';

const groupedMatches = computed(() => {
    const days: Record<string, { matches: MyGameweekMatch[]; totalPoints: number }> = {};
    for (const match of props.matches) {
        const day = DateUtils.toShortDayMonth(match.match_time, true);
        days[day] ??= { matches: [], totalPoints: 0 };
        days[day].matches.push(match);
        const points = matchPoints(match);
        if (points !== null) days[day].totalPoints += points;
    }
    return days;
});

function getPointsColor(points: number) {
    if (points == 0) { return 'text-red-500'; }
    if (points > 0) { return 'text-green-500'; }
}

function getPredictionColor(match: MyGameweekMatch) {
    const home = predictedHome(match);
    const away = predictedAway(match);
    if (home === undefined || away === undefined || !isFinished(match)) {
        return "text-gray-600";
    }
    if (home === match.final_home_score && away === match.final_away_score) {
        return "text-green-500";
    }
    if (outcome(home, away) === outcome(match.final_home_score!, match.final_away_score!)) {
        return "text-amber-500";
    }
    return "text-red-500";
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

.fade-slide-enter-active,
.fade-slide-leave-active {
    transition: opacity 150ms ease, transform 150ms ease;
}
.fade-slide-enter-from {
    opacity: 0;
    transform: translateY(-4px);
}
.fade-slide-leave-to {
    opacity: 0;
    transform: translateY(4px);
}

.icon-fade-enter-active,
.icon-fade-leave-active {
    transition: opacity 120ms ease;
}
.icon-fade-enter-from,
.icon-fade-leave-to {
    opacity: 0;
}
</style>
