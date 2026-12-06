<template>
    <RoundedContainer 
        v-for="notif in props.notifications" 
        :key="notif.id" 
    >
        <div class="flex items-center justify-between gap-4 flex-nowrap">
            <div class="flex items-center gap-2 min-w-0 max-w-full flex-1"
                :class="['transition-opacity', notif.read ? 'opacity-60' : 'opacity-100']"
            >
                <span 
                    v-if="!notif.read"
                    class="inline-block w-3 h-3 rounded-full me-1"
                    :class="getPriorityBadgeClass(notif.priority)"
                    :title="`Priority: ${notif.priority}`"
                ></span>
                <h3 class="text-xl font-semibold">{{ notif.template_data.header ?? formatType(notif.type) }}</h3>
            </div>
            <div class="flex flex-wrap gap-2 justify-end flex-shrink-0">
                <Dropdown>
                    <template #trigger>
                        <EllipsisVerticalIcon class="size-5 text-gray-500" />
                    </template>
                    <template #items="{ close }">
                        <button @click="toggleNotificationRead(notif); close();" 
                            class="dropdown-item item-separator"
                            >
                            {{ `Mark as ${notif.read ? 'un' : ''}read` }}
                        </button>
                        <button class="text-red-600 dropdown-item" @click="deleteNotification(notif); close();">
                            Delete
                        </button>
                    </template>
                </Dropdown>
            </div>
        </div>
        <div class="flex flex-col gap-2" :class="['transition-opacity', notif.read ? 'opacity-60' : 'opacity-100']">
            <div class="flex items-center justify-between">
                <div class="text-sm text-gray-700 dark:text-gray-300">
                    <div class="prose mt-2" v-if="notif.template_data.content" v-html="notif.template_data.content"></div>
                </div>
            </div>

            <span v-if="notif.expires_at" class="text-gray-500 text-sm">Expires {{ DateUtils.toFullDateTime(notif.expires_at) }}</span>
            <div class="flex items-center">
                <RouterLink 
                    :to="notif.link" 
                    class="text-blue-600 hover:underline text-sm"
                    @click="markAsRead(notif)"
                >
                    <template v-if="notif.template_data.link_text">
                        {{ notif.template_data.link_text }} →
                    </template>
                    <template v-else-if="notif.type === 'welcome_message'">
                        App Info →
                    </template>
                    <template v-else-if="notif.type === 'gameweek_created' || notif.type === 'gameweek_deadline'">
                        View Gameweek →
                    </template>
                </RouterLink>
                <div class="ms-auto">
                    <span class="text-gray-500">
                        {{ DateUtils.toRelevantDateOrTime(notif.created_at) }}
                    </span>
                </div>
            </div>
        </div>
    </RoundedContainer>
</template>

<script setup lang="ts">
/**
 * `notifications` are records of the myNotifications data object (notifications_view,
 * saved to the notifications table), so marking as read is a single-field save on the
 * record and deleting removes it from the data object; the bell count and every list
 * update on their own.
 */
import DateUtils from '../utils/dateUtils';
import { RoundedContainer, Dropdown } from './UI';
import type { Notification } from '../types';
import { EllipsisVerticalIcon } from '@heroicons/vue/24/solid';
import { toast } from "vue3-toastify";
import "vue3-toastify/dist/index.css";
import { getPriorityBadgeClass } from '../utils/sharedFunctions';

type NotificationRecord = Notification & { save(): Promise<boolean>; revert(): void; delete(): Promise<void> };

const props = defineProps<{
    notifications: NotificationRecord[],
    readonly?: boolean
}>();

const emit = defineEmits<{
    (e: 'notification-deleted', notification: Notification): void
    (e: 'notification-updated', notification: Notification, field: string, newValue: any): void
}>();

const formatType = (type: string): string => {
  return type
    .replace(/_/g, ' ')
    .replace(/\b\w/g, char => char.toUpperCase())
}

async function toggleNotificationRead(notif: NotificationRecord) {
    notif.read = !notif.read;
    if (await notif.save()) {
        emit("notification-updated", notif, 'read', notif.read);
    } else {
        notif.revert();
    }
}

/** Following a notification's link marks it as read (never back to unread). */
function markAsRead(notif: NotificationRecord) {
    if (!notif.read) toggleNotificationRead(notif);
}

async function deleteNotification(notif: NotificationRecord) {
    await notif.delete();
    emit("notification-deleted", notif);
    toast("Notification deleted.", {
        "type": "success",
        "position": "top-center"
    });
}
</script>
