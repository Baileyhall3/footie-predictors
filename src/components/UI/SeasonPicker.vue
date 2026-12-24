<!-- Row of season buttons; scrolls sideways when there are many. -->
<template>
    <div class="bg-white border-b border-gray-200">
        <div class="flex gap-2 overflow-x-auto px-4 py-3 no-scrollbar" role="group" aria-label="Season">
            <button
                v-for="season in props.seasons"
                :key="season.id"
                type="button"
                class="shrink-0 whitespace-nowrap rounded-full border px-3 py-1 text-sm font-medium transition"
                :class="season.id === selected
                    ? 'bg-blue-600 border-blue-600 text-white'
                    : 'bg-white border-gray-300 text-gray-700 hover:bg-gray-100'"
                :aria-pressed="season.id === selected"
                @click="selected = season.id"
            >
                {{ season.name }}
                <span v-if="season.isCurrent" class="font-normal">(current)</span>
                <span v-if="season.isWinner" role="img" aria-label="Season winner" title="Season winner">🏆</span>
            </button>
        </div>
    </div>
</template>

<script setup lang="ts">
export interface SeasonOption {
    id: string;
    name: string;
    isCurrent?: boolean;
    /** The profile's user won this season. */
    isWinner?: boolean;
}

const props = defineProps<{ seasons: SeasonOption[] }>();
const selected = defineModel<string | null>({ required: true });
</script>

<style scoped>
/* Touch screens swipe, so hide the scrollbar there; keep it for a mouse. */
@media (pointer: coarse) {
  .no-scrollbar {
    -ms-overflow-style: none; /* IE and Edge */
    scrollbar-width: none; /* Firefox */
  }
  .no-scrollbar::-webkit-scrollbar {
    display: none; /* Chrome, Safari, Opera */
  }
}
</style>
