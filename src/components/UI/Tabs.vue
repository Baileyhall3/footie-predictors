<template>
    <div
        class="flex flex-col"
        :class="pageScroll ? 'page-scroll' : 'h-full min-h-0'"
    >
        <!-- Tab headers -->
        <div class="z-10 bg-white shrink-0 border-b" :class="pageScroll ? 'sticky top-[var(--sticky-top)]' : 'relative'">
            <div class="flex overflow-x-auto no-scrollbar space-x-4">
                <button v-for="(tab, index) in tabs"
                    :key="index"
                    @click="selectTab(index)"
                    class="shrink-0 px-4 py-2 text-sm font-medium transition whitespace-nowrap"
                    :class="[
                        selected === index
                        ? `border-b-2 border-${props.borderColour}-600 text-${props.borderColour}-600`
                        : `text-gray-500 hover:text-${props.borderColour}-600`
                    ]"
                >
                    {{ tab.header }}
                </button>
            </div>
        </div>

        <!-- Tab content -->
         <div 
            class="flex-1 touch-pan-y"
            :class="{ 'overflow-y-auto min-h-0': !pageScroll }"
            @touchstart="onTouchStart"
            @touchmove="onTouchMove"
            @touchend="onTouchEnd"
        >
            <div :style="{ transform: `translateX(${deltaX * 0.25}px)` }" class="transition-transform pt-8">
                <slot />
            </div>
        </div>
    </div>
</template>
  
<script setup lang="ts">
import { ref, provide, inject, reactive, computed, watch } from 'vue';
import type { TouchEvent } from 'vue'

type BorderColor =
  | 'blue'
  | 'green'
  | 'purple'
  | 'gray';

export interface IProps {
    borderColour?: BorderColor,
    modelValue?: number;
}

const props = withDefaults(defineProps<IProps>(), {
    borderColour: 'blue',
    modelValue: 0
});

const emit = defineEmits<{
    (e: 'update:modelValue', value: number): void;
    (e: 'tab-selected', index: number): void;
}>();

// By default the tab content scrolls by itself. Inside a TabbedPage it scrolls with the page
// and the tab headers stick, --sticky-top px from its top. Tabs nested in these tabs don't.
const pageScroll = inject('pageScroll', false);
provide('pageScroll', false);

const tabs = reactive<{ header: string; index: number }[]>([]);
// const loadedTabs = reactive<boolean[]>([]);
const selected = ref(props.modelValue);

watch(() => props.modelValue, (newVal) => {
    selected.value = newVal;
});

const colorMap = {
    blue: 'border-blue-600 text-blue-600 hover:text-blue-600',
    green: 'border-green-600 text-green-600 hover:text-green-600',
    purple: 'border-purple-600 text-purple-600 hover:text-purple-600',
    black: 'border-black text-black hover:text-black',
    gray: 'border-gray-600 text-gray-600 hover:text-gray-600',
} as const;

function registerTab(header: string) {
    const index = tabs.length;
    tabs.push({ header, index });
    // loadedTabs.push(false);
    return index;
}

function selectTab(index: number) {
    selected.value = index;
    emit("tab-selected", index);
    emit("update:modelValue", index);
    // loadedTabs[index] = true;
}

provide('registerTab', registerTab);
provide('selectedTab', selected);
// provide('loadedTabs', loadedTabs);

// Swipe handling
const startY = ref(0);
const startX = ref(0)
const deltaX = ref(0)
const threshold = 60

function onTouchStart(e: TouchEvent) {
  startX.value = e.touches[0].clientX
  startY.value = e.touches[0].clientY
}

function onTouchMove(e: TouchEvent) {
  const dx = e.touches[0].clientX - startX.value
  const dy = e.touches[0].clientY - startY.value

  if (Math.abs(dx) > Math.abs(dy)) {
    deltaX.value = dx
  }
}

function onTouchEnd() {
  if (Math.abs(deltaX.value) > threshold) {
    if (deltaX.value < 0) {
      // Swipe left → next tab
      if (selected.value < tabs.length - 1) {
        selectTab(selected.value + 1)
      }
    } else {
      // Swipe right → previous tab
      if (selected.value > 0) {
        selectTab(selected.value - 1)
      }
    }
  }

  // Always snap back
  deltaX.value = 0
}
</script>
  
<style scoped>
/* Fill the page below whatever is stuck above, so on a phone the header stays scrolled
   away when switching to a tab with little content (or one that is still loading). */
@media (max-width: 767px) {
  .page-scroll {
    min-height: calc(100% - var(--sticky-top));
  }
}
.no-scrollbar {
  -ms-overflow-style: none; /* IE and Edge */
  scrollbar-width: none; /* Firefox */
}
.no-scrollbar::-webkit-scrollbar {
  display: none; /* Chrome, Safari, Opera */
}
</style>