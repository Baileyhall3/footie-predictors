<!-- A headline number, e.g. in a page header. -->
<template>
    <div class="flex flex-col justify-between bg-gray-100 border border-gray-150 rounded-lg px-3 py-2 min-w-0">
        <p class="text-xs md:text-sm text-gray-600">{{ props.label }}</p>
        <p class="flex flex-wrap items-baseline gap-x-1">
            <span class="text-xl md:text-2xl font-semibold text-gray-900">{{ props.value }}</span>
            <span v-if="props.detail" class="text-xs md:text-sm text-gray-500">{{ props.detail }}</span>
            <ArrowUpIcon v-if="props.trend === 'up'" class="size-4 self-center text-green-600" role="img" aria-label="Up since last gameweek" />
            <ArrowDownIcon v-else-if="props.trend === 'down'" class="size-4 self-center text-red-600" role="img" aria-label="Down since last gameweek" />
        </p>
    </div>
</template>

<script setup lang="ts">
import { ArrowDownIcon, ArrowUpIcon } from '@heroicons/vue/24/solid';

const props = defineProps<{
    label: string;
    value: string | number;
    detail?: string;
    trend?: 'up' | 'down' | 'same';
}>();
</script>
