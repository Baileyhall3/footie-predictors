<!-- One day of matches: the date, the points won that day and the match tiles (default slot). -->
<template>
    <div>
        <div class="flex justify-between">
            <h3 class="text-lg" v-if="props.label">{{ props.label }}</h3>
            <span :class="props.points! > 0 ? 'text-green-500' : ''" class="font-semibold ml-auto" v-if="props.points">
                +{{ props.points }}pts
            </span>
        </div>

        <div :class="{ 'grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4' : !props.oneMatchPerRow }">
            <slot />
        </div>
    </div>
</template>

<script setup lang="ts">
const props = defineProps<{
    label?: string;
    points?: number;
    oneMatchPerRow?: boolean;
}>();
</script>
