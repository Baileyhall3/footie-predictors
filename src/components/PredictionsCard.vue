<template>
    <div class="flex justify-between items-center" v-if="props.header || $slots.header" :class="{ 'mb-4' : !matchesCollapsed }">
        <div class="items-center flex">
            <slot name="header"></slot>
            <h3 class="text-xl font-semibold" v-if="!$slots.header">{{ props.header }}</h3>
            <LockClosedIcon class="size-5 ms-2" v-if="props.locked && props.showLockedIcon" title="Gameweek is locked" />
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

            <!-- View toggle: what is shown on top / underneath each match (locked gameweeks only) -->
            <div v-if="showViewToggle" key="view-toggle" class="flex flex-wrap items-center gap-2 mb-2">
                <div
                    class="relative grid bg-gray-100 border border-gray-200 rounded-full p-0.5 text-sm"
                    :style="{ gridTemplateColumns: `repeat(${availableViews.length}, minmax(0, 1fr))` }"
                    role="tablist"
                >
                    <span
                        class="absolute top-0.5 bottom-0.5 left-0.5 rounded-full bg-white shadow transition-transform duration-200 ease-out"
                        :style="{
                            width: `calc((100% - 0.25rem) / ${availableViews.length})`,
                            transform: `translateX(${activeViewIndex * 100}%)`,
                        }"
                    ></span>
                    <button
                        v-for="view in availableViews"
                        :key="view.value"
                        type="button"
                        role="tab"
                        :aria-selected="viewMode === view.value"
                        :title="view.title"
                        @click.prevent="setViewMode(view.value)"
                        class="relative z-10 flex items-center justify-center gap-1 px-3 py-1 rounded-full transition-colors whitespace-nowrap"
                        :class="viewMode === view.value ? 'text-blue-600 font-medium' : 'text-gray-500 hover:text-gray-700'"
                    >
                        <component :is="view.icon" class="size-4" />
                        {{ view.label }}
                    </button>
                </div>

                <MemberLookup
                    v-if="viewMode === 'member'"
                    ref="memberLookup"
                    :members="props.members ?? []"
                    v-model="selectedMemberId"
                    @close="onMemberLookupClosed"
                />
            </div>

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

                            <Transition name="fade-slide" mode="out-in">
                                <div :key="topRowKey(match)" class="flex justify-center">
                                    <HomeAndAwayScore
                                        v-if="topRow(match) === 'final'"
                                        :homeScore="match.final_home_score"
                                        :awayScore="match.final_away_score"
                                    />
                                    <HomeAndAwayScore
                                        v-else-if="topRow(match) === 'member'"
                                        :homeScore="memberPrediction(match)?.predicted_home_score"
                                        :awayScore="memberPrediction(match)?.predicted_away_score"
                                        :class="getPredictionColor(match, memberPrediction(match)?.predicted_home_score, memberPrediction(match)?.predicted_away_score)"
                                    />
                                    <HomeAndAwayScore
                                        v-else
                                        :homeScore="predictedHome(match)"
                                        :awayScore="predictedAway(match)"
                                        :class="getPredictionColor(match)"
                                    />
                                </div>
                            </Transition>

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
                                    :key="String(topRow(match) !== 'mine')"
                                    class="flex justify-center"
                                >
                                    <HomeAndAwayScore
                                        v-if="topRow(match) !== 'mine'"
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
 *
 * Once the gameweek is locked a toggle row picks what each match shows on top / underneath:
 *  - 'time'   : my prediction / kick-off time (default)
 *  - 'actual' : the final score / my prediction (needs `showActualAndPredictedScores`)
 *  - 'member' : a group member's prediction / my prediction (needs `members`). The member
 *               is picked with a searchable lookup; their predictions come in through
 *               `memberPredictions` (`member-selected` tells the parent whom to load).
 */
import { computed, nextTick, ref, watch } from 'vue';
import DateUtils from '../utils/dateUtils';
import { LockClosedIcon, ChevronDownIcon, ChevronUpIcon, ChevronRightIcon } from "@heroicons/vue/24/solid";
import { TargetIcon, ClockIcon, UsersIcon, Check } from 'lucide-vue-next';
import MemberLookup from './UI/input/MemberLookup.vue';
import type { MemberLookupOption } from './UI/input/MemberLookup.vue';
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

/** A group member to compare against (user_id, username, and optionally picture / colour). */
export type PredictionsCardMember = MemberLookupOption;

/** A group member's prediction for one match. */
export interface MemberPrediction {
    user_id: string;
    match_id: string;
    predicted_home_score: number | null;
    predicted_away_score: number | null;
}

export type PredictionsViewMode = 'time' | 'actual' | 'member';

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
    /** Group members selectable in the 'member' view; the view is offered only when given. */
    members?: PredictionsCardMember[];
    /** Predictions of group members (at least the selected one's), matched on user_id + match_id. */
    memberPredictions?: MemberPrediction[];
}

const props = withDefaults(defineProps<IProps>(), {
    locked: false,
    topMargin: 6,
    includeSubmitBtn: true,
    defaultMissingToZero: true,
});
const emit = defineEmits<{
    (e: 'predictions-submitted'): void;
    /** A member was picked in the 'member' view (null when it was left). Load their predictions. */
    (e: 'member-selected', userId: string | null): void;
}>();

const matchesCollapsed = ref(false);
const isSubmitting = ref(false);

const hasMatches = computed(() => props.matches.length > 0);

// #region View mode
const viewMode = ref<PredictionsViewMode>('time');
const selectedMemberId = ref<string | null>(null);
const memberLookup = ref<InstanceType<typeof MemberLookup> | null>(null);
/** The view to return to if the member lookup is dismissed without picking anyone. */
let viewBeforeMember: PredictionsViewMode = 'time';

const availableViews = computed(() => {
    const views: { value: PredictionsViewMode; label: string; title: string; icon: any }[] = [
        { value: 'time', label: 'Times', title: 'My predictions with kick-off times', icon: ClockIcon },
    ];
    if (props.showActualAndPredictedScores) {
        views.push({ value: 'actual', label: 'Results', title: 'Final scores with my predictions', icon: TargetIcon });
    }
    if (props.members?.length) {
        views.push({ value: 'member', label: 'Compare', title: "A member's predictions with mine", icon: UsersIcon });
    }
    return views;
});

const showViewToggle = computed(() => props.locked && hasMatches.value && availableViews.value.length > 1);
const activeViewIndex = computed(() => Math.max(0, availableViews.value.findIndex(v => v.value === viewMode.value)));

/** The view actually applied: the toggle only takes effect while it is shown. */
const effectiveView = computed<PredictionsViewMode>(() => showViewToggle.value ? viewMode.value : 'time');

async function setViewMode(mode: PredictionsViewMode) {
    if (mode === viewMode.value) return;
    if (mode === 'member') {
        viewBeforeMember = viewMode.value;
        viewMode.value = 'member';
        // A member must be picked: open the lookup straight away.
        if (!selectedMemberId.value) {
            await nextTick();
            memberLookup.value?.open();
        }
        return;
    }
    viewMode.value = mode;
}

function onMemberLookupClosed(selected: boolean) {
    if (!selected && !selectedMemberId.value) viewMode.value = viewBeforeMember;
}

watch(selectedMemberId, id => emit('member-selected', id));

// Fall back to the default view when the current one stops being available.
watch(availableViews, views => {
    if (!views.some(v => v.value === viewMode.value)) viewMode.value = 'time';
});
watch(() => props.members, members => {
    if (selectedMemberId.value && !members?.some(m => m.user_id === selectedMemberId.value)) {
        selectedMemberId.value = null;
    }
});

/** The selected member's predictions, by match id. */
const memberPredictionsByMatch = computed(() => {
    const byMatch = new Map<string, MemberPrediction>();
    if (!selectedMemberId.value) return byMatch;
    for (const prediction of props.memberPredictions ?? []) {
        if (prediction.user_id === selectedMemberId.value) byMatch.set(prediction.match_id, prediction);
    }
    return byMatch;
});

const memberPrediction = (match: MyGameweekMatch) => memberPredictionsByMatch.value.get(match.id);

/** What the top score row shows: the final score, the member's prediction, or mine. */
function topRow(match: MyGameweekMatch): 'final' | 'member' | 'mine' {
    if (effectiveView.value === 'actual' && isFinished(match)) return 'final';
    if (effectiveView.value === 'member' && selectedMemberId.value) return 'member';
    return 'mine';
}

const topRowKey = (match: MyGameweekMatch) =>
    topRow(match) === 'member' ? `member:${selectedMemberId.value}` : topRow(match);
// #endregion

const isFinished = (match: MyGameweekMatch) =>
    match.final_home_score !== null && match.final_away_score !== null;

/** Unfinished matches without a prediction default to 0-0, as before. */
const missing = (match: MyGameweekMatch) =>
    props.defaultMissingToZero && !isFinished(match) ? 0 : undefined;
const predictedHome = (match: MyGameweekMatch) => match.predicted_home_score ?? missing(match);
const predictedAway = (match: MyGameweekMatch) => match.predicted_away_score ?? missing(match);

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

/** Colour of a prediction (mine by default) by how it compares to the final score. */
function getPredictionColor(
    match: MyGameweekMatch,
    home: number | null | undefined = predictedHome(match),
    away: number | null | undefined = predictedAway(match),
) {
    if (home == null || away == null || !isFinished(match)) {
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
</style>
