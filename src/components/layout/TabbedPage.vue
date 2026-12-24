<!--
    A page with tabs that scrolls as one: the header scrolls away, the tabs stick to the top.
     - header:  scrolls away (PageHeader)
     - sticky:  optional, sticks above the tabs (e.g. a season picker)
     - default: the <Tabs>, which stick by themselves in here
    Goes in a full-height flex column, below anything that never scrolls (GroupMobileHeader).
-->
<template>
    <div ref="scroller" class="flex-1 min-h-0 overflow-y-auto" :style="{ '--sticky-top': `${stickyTop}px` }">
        <slot name="header" />
        <div v-if="slots.sticky" ref="stickyBar" class="sticky top-0 z-20">
            <slot name="sticky" />
        </div>
        <slot />
    </div>
</template>

<script setup lang="ts">
import { computed, provide, ref, useSlots, watch } from 'vue';
import { useRoute } from 'vue-router';
import { useElementSize } from '@vueuse/core';

const slots = useSlots();
const route = useRoute();

const scroller = ref<HTMLElement | null>(null);
const stickyBar = ref<HTMLElement | null>(null);

// Measured, as a visible scrollbar makes the season picker taller. The tabs stick right below it.
const { height } = useElementSize(stickyBar, undefined, { box: 'border-box' });
const stickyTop = computed(() => Math.floor(height.value));

provide('pageScroll', true);

// The same page can be reused for another group, user or gameweek: start that at the top.
watch(() => route.path, () => scroller.value?.scrollTo(0, 0), { flush: 'post' });
</script>
