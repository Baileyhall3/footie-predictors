<template>
    <router-link to="/notifications" class="relative hover:underline me-2">
        <BellIcon class="size-5" />
        <span
            v-if="unreadCount > 0"
            class="absolute -top-1 -right-1 inline-flex items-center justify-center px-1 py-0.5 text-[10px] leading-none text-white bg-red-600 rounded-full"
        >
            {{ displayNotifCount }}
        </span>
    </router-link>
</template>

<script lang="ts">
import { getDataObjectById } from 'supabase-dataobject-core';
import { DO } from '../../api/dataObjectStore';

const myNotificationsDs = getDataObjectById<any>(DO.myNotifications)!;
</script>

<script setup lang="ts">
import { BellIcon } from '@heroicons/vue/24/outline';
import { computed } from 'vue';

const unreadCount = computed(() => myNotificationsDs.data.filter(x => !x.read).length);

const displayNotifCount = computed(() => unreadCount.value > 9 ? '9+' : unreadCount.value);
</script>
