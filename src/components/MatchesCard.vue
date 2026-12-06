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
    </div>

    <TransitionGroup name="scores" tag="div">
        <template v-if="!matchesCollapsed || !props.allowCollapse">
            <div v-for="(matches, day) in groupedMatches" :key="day" :class="'mt-' + props.topMargin">
                <h3 class="text-lg" v-if="!props.disableTimeHeader">
                    {{ day }}
                </h3>

                <div :class="{ 'grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4' : !props.oneMatchPerRow }">
                    <component
                        :is="props.matchesClickable ? 'router-link' : 'div'"
                        :to="props.matchesClickable ? `/match/${match.id}` : undefined"
                        :key="match.id"
                        class="flex flex-col items-center py-2 bg-gray-100 border border-gray-150 mt-2 rounded-md px-2"
                        v-for="match in matches"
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
                                :homeScore="displayScore(match, 'final_home_score')"
                                :awayScore="displayScore(match, 'final_away_score')"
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

                        <div class="grid grid-cols-[43%_14%_43%] w-full items-center mt-1" style="min-height: 1.5rem;">
                            <div></div>
                            <div v-if="!props.disableMatchTime" class="text-gray-500 text-sm text-center">
                                {{ DateUtils.toTime(match.match_time) }}
                            </div>
                            <div></div>
                        </div>

                        <!-- Admin: set final scores of custom matches (no API match to take them from) -->
                        <div class="justify-between flex gap-8 h-5" v-if="props.isAdmin && !match.api_match_id">
                            <div class="flex rounded overflow-hidden items-center flex-start">
                                <button @click.prevent="changeScore(match, 'final_home_score', -1)" class="bg-gray-400 text-white px-2 py-0.5">-</button>
                                <button @click.prevent="changeScore(match, 'final_home_score', 1)" class="bg-blue-500 text-white px-2 py-0.5">+</button>
                            </div>
                            <div class="flex rounded overflow-hidden items-center">
                                <button @click.prevent="changeScore(match, 'final_away_score', -1)" class="bg-gray-400 text-white px-2 py-1">-</button>
                                <button @click.prevent="changeScore(match, 'final_away_score', 1)" class="bg-blue-500 text-white px-2 py-1">+</button>
                            </div>
                        </div>

                        <button v-if="props.canRemove && !props.locked" @click.prevent="emit('match-removed', match.id)" class="text-red-500">Remove</button>
                    </component>
                </div>
            </div>
        </template>
    </TransitionGroup>
</template>

<script setup lang="ts">
/**
 * Lists matches grouped by day with their final scores (or kick-off times).
 * Used for results, upcoming matches and gameweek admin (setting custom match scores,
 * removing matches). The predictions variant is PredictionsCard.
 *
 * `matches` may be data object records or plain objects. Admin score changes are
 * assigned on the match itself: on a record that makes it a pending change
 * (`record.hasChanges`), which the page saves; `update-score` is emitted as well.
 */
import { computed, ref } from 'vue';
import DateUtils from '../utils/dateUtils';
import { LockClosedIcon, ChevronDownIcon, ChevronUpIcon } from "@heroicons/vue/24/solid";
import HomeAndAwayScore from './UI/scoreCard/HomeAndAwayScore.vue';

export interface MatchItem {
    id: string;
    home_team: string;
    away_team: string;
    home_team_crest?: string | null;
    away_team_crest?: string | null;
    match_time: string | Date;
    final_home_score?: number | null;
    final_away_score?: number | null;
    api_match_id?: number | string | null;
}

export interface IProps {
    matches: MatchItem[];
    locked?: boolean;
    isAdmin?: boolean;
    canRemove?: boolean;
    topMargin?: number;
    header?: string;
    allowCollapse?: boolean;
    showLockedIcon?: boolean;
    oneMatchPerRow?: boolean;
    matchesClickable?: boolean;
    disableTimeHeader?: boolean;
    disableMatchTime?: boolean;
}

const props = withDefaults(defineProps<IProps>(), {
    locked: false,
    isAdmin: false,
    canRemove: false,
    topMargin: 6,
});

const emit = defineEmits<{
    (e: 'update-score', change: { matchId: string; field: string; value: number }): void;
    (e: 'match-removed', matchId: string): void;
}>();

const matchesCollapsed = ref(false);

const groupedMatches = computed(() => {
    const days: Record<string, MatchItem[]> = {};
    for (const match of props.matches) {
        const day = DateUtils.toShortDayMonth(match.match_time, true);
        (days[day] ??= []).push(match);
    }
    return days;
});

/** Admins editing a custom match start from 0-0 instead of "-". */
function displayScore(match: MatchItem, field: 'final_home_score' | 'final_away_score') {
    const score = match[field];
    return (score === null || score === undefined) && !match.api_match_id && props.isAdmin ? 0 : score;
}

function changeScore(match: MatchItem, field: 'final_home_score' | 'final_away_score', increment: number) {
    const newScore = Math.max(0, (Number(match[field]) || 0) + increment);
    match[field] = newScore;
    emit('update-score', { matchId: match.id, field, value: newScore });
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
