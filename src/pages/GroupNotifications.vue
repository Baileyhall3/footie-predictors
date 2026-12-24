<template>
    <LoadingScreen v-if="loading" />
    <div class="h-full flex flex-col min-h-0" v-else>
        <GroupMobileHeader v-if="isMobileNav">
          <template #actions>
            <GroupNotificationsActionItems :groupId="groupId" />
          </template>
        </GroupMobileHeader>
        <TabbedPage>
            <template #header>
                <PageHeader>
                    <template #header>
                        <img 
                            :src="group?.icon_url ?? '/images/green-football-md.png'" 
                            class="w-10 h-10 flex-shrink-0" 
                            alt="Group Logo"
                        />
                        <div>
                            <h2 class="text-2xl font-bold truncate">{{ group?.name }}</h2>
                            <h6 class="text-gray-500">Notifications</h6>
                        </div>
                    </template>
                    <template #actionItems>
                        <GroupNotificationsActionItems :groupId="groupId" v-if="!isMobileNav" />
                    </template>
                </PageHeader>
            </template>
            <Tabs>
                <Tab header="Notifications">
                    <LoadingContainer v-if="notifsLoading" />
                    <template v-else>
                        <div class="flex flex-col gap-2 mb-8 md:flex-row">
                            <button 
                                @click="markAllAsRead" 
                                class="px-4 py-2 flex items-center bg-blue-600 text-white rounded-md hover:bg-blue-700 disabled:opacity-50 justify-center md:justify-normal"
                                :disabled="unreadNotifications.length === 0"
                                :title="unreadNotifications.length === 0 ? 'All notifications have been read' : 'Mark all notifications as read'"
                            >
                                <CheckCheck class="size-5 me-2" />
                                Mark All as Read
                            </button>
                            <button 
                                @click="deleteAllRead" 
                                class="px-4 py-2 flex items-center bg-red-500 text-white rounded-md hover:bg-red-600 disabled:opacity-50 justify-center md:justify-normal"
                                :disabled="readNotifications.length === 0"
                                :title="readNotifications.length === 0 ? 'No notifications have been read' : 'Delete all notifications that have been read'"
                            >
                                <Trash2 class="size-5 me-2" />  
                                Delete All Read
                            </button>
                        </div>
                        <RoundedContainer v-if="notifications.length === 0">
                            <p class="text-gray-600">
                                No notifications for this group yet.
                            </p>
                        </RoundedContainer>

                        <NotificationCard :notifications="notifications" @notification-deleted="getNotifications" />
                    </template>
                </Tab>  
                <Tab header="Preferences">
                    <RoundedContainer>
                        <NotificationPreferences :preferences="preferences" />
                    </RoundedContainer>
                </Tab>
            </Tabs>
        </TabbedPage>
    </div>
</template>

<script lang="ts">
import { getDataObjectById } from 'supabase-dataobject-core';
import { DO } from '../api/dataObjectStore';

const groupDs = getDataObjectById<any>(DO.group)!;
const myNotificationsDs = getDataObjectById<any>(DO.myNotifications)!;
const myPreferencesDs = getDataObjectById<any>(DO.myNotificationPreferences)!;
</script>

<script setup lang="ts">
import { Tab, Tabs, RoundedContainer } from '../components/UI';
import PageHeader from '../components/PageHeader.vue';
import TabbedPage from '../components/layout/TabbedPage.vue';
import { computed, watch } from 'vue';
import type { Notification } from '../types';
import { useRoute } from "vue-router";
import LoadingScreen from '../components/LoadingScreen.vue';
import { userStore } from '../store/userStore';
import LoadingContainer from '../components/LoadingContainer.vue';
import { toast } from "vue3-toastify";
import "vue3-toastify/dist/index.css";
import NotificationPreferences from '../components/NotificationPreferences.vue';
import NotificationCard from '../components/NotificationCard.vue';
import { CheckCheck, Trash2 } from 'lucide-vue-next';
import GroupNotificationsActionItems from '../components/UI/actionItems/GroupNotifications.vue';
import GroupMobileHeader from '../components/nav/GroupMobileHeader.vue';
import { useLayout } from '../shared';
import { ensureGroup, ensureScope, isScopeLoaded, scopeFor } from '../api/dataObjectStore';

const { isMobile, isMobileNav } = useLayout();
const route = useRoute();

const groupId = computed(() => String(route.params.id || route.query.id || ''));

// The user's notifications are loaded at sign-in (and kept current by realtime);
// this page shows the ones for this group.
watch(groupId, (id) => { if (id) ensureGroup(id); }, { immediate: true });
watch(() => userStore.user?.id, (userId) => {
    if (!userId) return;
    ensureScope(DO.myNotifications, scopeFor.myNotifications(userId));
    ensureScope(DO.myNotificationPreferences, scopeFor.myNotificationPreferences(userId));
}, { immediate: true });

const groupLoaded = computed(() => isScopeLoaded(DO.group, scopeFor.group(groupId.value).key));
const group = computed(() => groupLoaded.value ? groupDs.currentRecord : undefined);
const loading = computed(() => !groupLoaded.value);

const notifsLoading = computed(() => !userStore.user
    || !isScopeLoaded(DO.myNotifications, scopeFor.myNotifications(userStore.user.id).key));
const preferencesLoaded = computed(() => !!userStore.user
    && isScopeLoaded(DO.myNotificationPreferences, scopeFor.myNotificationPreferences(userStore.user.id).key));

const notifications = computed<Notification[]>(() => notifsLoading.value
    ? []
    : myNotificationsDs.data.filter(x => x.group_id === groupId.value)
);
const preferences = computed(() => preferencesLoaded.value
    ? myPreferencesDs.data.filter(x => x.group_id === groupId.value)
    : []
);

const unreadNotifications = computed(() => notifications.value.filter(x => !x.read));
const readNotifications = computed(() => notifications.value.filter(x => x.read));

/** Deleting a notification already removes it from the data object. */
function getNotifications() {}

async function markAllAsRead() {
    const unread = unreadNotifications.value;
    if (unread.length == 0) return;

    for (const notif of unread) notif.read = true;
    if (await myNotificationsDs.saveChanges()) {
        toast("Notifications updated!", {
            "type": "success",
            "position": "top-center"
        });
    } else {
        myNotificationsDs.cancelChanges();
    }
}

async function deleteAllRead() {
    const read = readNotifications.value;
    if (read.length == 0) return;

    if (await myNotificationsDs.bulkDelete(read.map(n => n.id))) {
        toast("All read notifications deleted.", {
            "type": "success",
            "position": "top-center"
        });
    }
}
</script>
