<!--
    A single match: teams and crests, with slots for what goes between and underneath them.
     - score:   between the teams
     - detail:  under the score (kick-off time, prediction, ...)
     - points:  bottom right
     - default: anything below, e.g. edit buttons
-->
<template>
    <component
        :is="props.to ? 'router-link' : 'div'"
        :to="props.to"
        class="flex flex-col items-center py-2 bg-gray-100 border border-gray-150 mt-2 rounded-md px-2"
    >
        <div class="grid grid-cols-[43%_14%_43%] w-full items-center justify-center">
            <div class="flex items-center space-x-2 justify-end">
                <div class="flex items-center gap-2 min-w-0">
                    <div class="truncate text-m  min-w-0">
                        {{ props.homeTeam }}
                    </div>
                    <img
                        :src="props.homeCrest ?? '/images/default_club_badge.png'"
                        alt="Home Team"
                        class="w-6 h-6 flex-shrink-0"
                    />
                </div>
            </div>

            <slot name="score" />

            <div class="flex items-center space-x-2 justify-start">
                <div class="flex items-center gap-2 min-w-0">
                    <img
                        :src="props.awayCrest ?? '/images/default_club_badge.png'"
                        alt="Away Team"
                        class="w-6 h-6 flex-shrink-0"
                    />
                    <div class="truncate text-m min-w-0">
                        {{ props.awayTeam }}
                    </div>
                </div>
            </div>
        </div>

        <div class="grid grid-cols-[43%_14%_43%] w-full items-center mt-1" style="min-height: 1.5rem;">
            <div></div>
            <slot name="detail"><div></div></slot>
            <slot name="points" />
        </div>

        <slot />
    </component>
</template>

<script setup lang="ts">
const props = defineProps<{
    homeTeam: string;
    awayTeam: string;
    homeCrest?: string | null;
    awayCrest?: string | null;
    /** Makes the whole tile a link. */
    to?: string;
}>();
</script>
