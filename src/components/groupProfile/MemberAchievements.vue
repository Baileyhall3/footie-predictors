<!-- A member's achievements in one group, across all of its seasons. -->
<template>
    <LoadingContainer v-if="!loaded" bgColor="none" />
    <div v-else class="mb-8">
        <div class="mb-4 px-1">
            <h3 class="text-lg font-semibold">{{ unlockedCount }} of {{ achievements.length }} unlocked</h3>
            <p class="text-sm text-gray-500">Earned in this group, across all seasons.</p>
        </div>
        <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            <AchievementCard v-for="a in achievements" :key="a.id" :achievement="a" />
        </div>
    </div>
</template>

<script lang="ts">
import { getDataObjectById } from 'supabase-dataobject-core';
import { DO } from '../../api/dataObjectStore';

const achievementsDs = getDataObjectById<any>(DO.memberAchievements)!;
</script>

<script setup lang="ts">
import { computed, watch } from 'vue';
import AchievementCard from '../UI/AchievementCard.vue';
import LoadingContainer from '../LoadingContainer.vue';
import { ensureScope, isScopeLoaded, scopeFor } from '../../api/dataObjectStore';

const props = defineProps<{
    groupId: string;
    userId: string;
}>();

const scope = computed(() => scopeFor.memberAchievements(props.groupId, props.userId));
watch(scope, x => ensureScope(DO.memberAchievements, x), { immediate: true });
const loaded = computed(() => isScopeLoaded(DO.memberAchievements, scope.value.key));

/** Unlocked first, most recent first; locked ones keep their usual order. */
const achievements = computed(() => loaded.value
    ? [...achievementsDs.data].sort((a, b) =>
        Number(b.is_unlocked) - Number(a.is_unlocked)
        || (b.awarded_at ?? '').localeCompare(a.awarded_at ?? ''))
    : []
);
const unlockedCount = computed(() => achievements.value.filter(x => x.is_unlocked).length);
</script>
