<template>
    <div class="h-full flex flex-col min-h-0">
        <LoadingScreen v-if="isLoading" />
        <NoAccess v-else-if="!hasAccess" />
        <template v-else>
            <GroupMobileHeader v-if="isMobileNav" />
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
                                <router-link :to="`/group/${group?.id}`" class="hover:text-blue-600">
                                    <h2 class="text-2xl font-bold truncate">{{ group?.name }}</h2>
                                </router-link>
                                <h6 class="text-gray-500">Admin View</h6>
                            </div>
                        </template>
                    </PageHeader>
                </template>
                <Tabs>
                    <Tab header="Submitted Predictions">
                        <RoundedContainer v-if="memberPredictionsStatus.length === 0">
                            <p class="text-lg font-medium mb-2">No data yet!</p>
                        </RoundedContainer>
                        <RoundedContainer v-else>
                            <div class="flex flex-col md:flex-row md:items-center md:justify-between gap-4 mb-4">
                                <h3 class="text-2xl font-semibold">Members' Submitted Predictions</h3>
                                <SearchBar2 v-model="memberSearchQuery" placeholder="Search for member..." />
                            </div>
                            <div class="flex gap-2 flex-wrap mb-4">
                                <!-- Example filter buttons -->
                                <button class="px-3 py-1 bg-gray-200 rounded hover:bg-gray-300"
                                    @click="setActiveFilter('all')"
                                    :class="{ 'border border-blue-600' : activeMemberFilter === 'all' }"
                                >
                                    All
                                </button>
                                <button class="px-3 py-1 bg-gray-200 rounded hover:bg-gray-300"
                                    @click="setActiveFilter('submitted')"
                                    :class="{ 'border border-blue-600' : activeMemberFilter === 'submitted' }"
                                >
                                    Submitted
                                </button>
                                <button class="px-3 py-1 bg-gray-200 rounded hover:bg-gray-300"
                                    @click="setActiveFilter('unsubmitted')"
                                    :class="{ 'border border-blue-600' : activeMemberFilter === 'unsubmitted' }"
                                >
                                    Unsubmitted
                                </button>
                            </div>
                            <div v-if="unsubmittedMembers.length" class="rounded-md bg-gray-200 p-2 justify-center mb-2">
                                <div class="flex justify-center mt-2 mb-2">
                                    <ExclamationTriangleIcon class="size-6 text-yellow-600" />
                                    <span class="ms-2 font-medium">Some members have not submitted all predictions</span>
                                </div>
                                <div class="w-full">
                                    <button 
                                        @click="reminderDialog.show()" 
                                        class="p-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 disabled:opacity-50 w-full flex justify-center items-center"
                                    >
                                        <Send class="size-4 me-2" />
                                        Send Reminder
                                    </button>
                                </div>
                            </div>
                            <div v-for="(member, index) in groupedMembers" :key="member.user_id" 
                                class="flex justify-between items-center py-3"
                                :class="{'border-b': index !== groupedMembers.length - 1}">
                                <router-link :to="`/user-group-profile/${group.id}/${member.user_id}`">
                                    <UsernameDisplay :user="member">
                                        <template #additionalDisplay>
                                            <div title="Member has not submitted all predictions">
                                                <ExclamationTriangleIcon class="size-5 text-yellow-600" v-if="member.predictions_submitted < member.total_matches" />
                                            </div>
                                        </template>
                                    </UsernameDisplay>
                                </router-link>
                                <span class="font-medium">
                                    {{ member.predictions_submitted }} / {{ member.total_matches }}
                                </span>
                            </div>
                        </RoundedContainer>
                    </Tab>
                    <Tab header="Notifications">
                        <DataGrid 
                            ref="notificationsGridRef"
                            :data="preferencesGridData" 
                            hideVerticalLines 
                            headerBgColor="rgb(22 163 74 /1)"
                            disableActiveCell
                        >
                            <template #cardHeader>
                                <div class="py-2 ms-2">
                                    <div>
                                        <span>All group members and their notification preferences.</span>
                                    </div>
                                    <div>
                                        <span>Users with a slashed bell will not receive notifications of the specified type.</span>
                                    </div>
                                </div>
                            </template>
                            <template #columns="{ row }">
                                <GridCol field="username" colName="Username" width="200px">
                                    <template #display="{ row }">
                                        <UsernameDisplay :user="row" :currentUserId="userStore.user?.id" />
                                    </template>
                                </GridCol>
                                <GridCol field="admin_announcement" colName="Admin Announcement" width="60px" colTitle="Total Points" sortable type="string" align-content="center">
                                    <template #display="{ row }">
                                        <BellIcon 
                                            class="size-5" 
                                            v-if="row.admin_announcement" 
                                        />
                                        <BellSlashIcon 
                                            class="size-5" 
                                            v-else 
                                        />
                                    </template>
                                </GridCol>
                                <GridCol field="gameweek_created" colName="Gameweek Created" width="60px" colTitle="Total Points" sortable type="string" align-content="center">
                                    <template #display="{ row }">
                                        <BellIcon 
                                            class="size-5" 
                                            v-if="row.gameweek_created" 
                                        />
                                        <BellSlashIcon 
                                            class="size-5" 
                                            v-else 
                                        />
                                    </template>
                                </GridCol>
                                <GridCol field="gameweek_deadline" colName="Gameweek Deadline" width="60px" colTitle="Total Points" sortable type="string" align-content="center">
                                    <template #display="{ row }">
                                        <BellIcon 
                                            class="size-5" 
                                            v-if="row.gameweek_deadline" 
                                        />
                                        <BellSlashIcon 
                                            class="size-5" 
                                            v-else 
                                        />
                                    </template>
                                </GridCol>
                                <GridCol field="gameweek_finished" colName="Gameweek Finished" width="60px" colTitle="Total Points" sortable type="string" align-content="center">
                                    <template #display="{ row }">
                                        <BellIcon 
                                            class="size-5" 
                                            v-if="row.gameweek_finished" 
                                        />
                                        <BellSlashIcon 
                                            class="size-5" 
                                            v-else 
                                        />
                                    </template>
                                </GridCol>
                                <GridCol field="predictions_reminder" colName="Predictions Reminder" width="60px" colTitle="Total Points" sortable type="string" align-content="center">
                                    <template #display="{ row }">
                                        <BellIcon 
                                            class="size-5" 
                                            v-if="row.predictions_reminder" 
                                        />
                                        <BellSlashIcon 
                                            class="size-5" 
                                            v-else 
                                        />
                                    </template>
                                </GridCol>
                            </template>
                        </DataGrid>
                    </Tab>
                </Tabs>
            </TabbedPage>
        </template>
    </div>

    <PredictionsReminder :groupMembers="unsubmittedMembers" :groupId="group?.id" :gameweek="activeGameweek" ref="reminderDialog" />
</template>

<script lang="ts">
import { getDataObjectById } from 'supabase-dataobject-core';
import { DO } from '../api/dataObjectStore';

const groupDs = getDataObjectById<any>(DO.group)!;
const seasonGameweeksDs = getDataObjectById<any>(DO.seasonGameweeks)!;
const memberPredictionStatusDs = getDataObjectById<any>(DO.memberPredictionStatus)!;
const groupNotificationPreferencesDs = getDataObjectById<any>(DO.groupNotificationPreferences)!;
</script>

<script setup lang="ts">
import { ref, computed, watch } from 'vue';
import { useRoute } from "vue-router";
import NoAccess from '../components/NoAccess.vue';
import LoadingScreen from '../components/LoadingScreen.vue';
import { Tab, Tabs, RoundedContainer } from '../components/UI';
import PageHeader from '../components/PageHeader.vue';
import TabbedPage from '../components/layout/TabbedPage.vue';
import UsernameDisplay from '../components/UI/UsernameDisplay.vue';
import { SearchBar2 } from '../components/UI/input';
import { ExclamationTriangleIcon } from '@heroicons/vue/24/outline';
import { Send } from 'lucide-vue-next'; 
import PredictionsReminder from '../components/dialogs/PredictionsReminder.vue';
import DataGrid from '../components/UI/grid/DataGrid.vue';
import GridCol from '../components/UI/grid/GridCol.vue';
import { userStore } from '../store/userStore';
import { BellIcon, BellSlashIcon } from '@heroicons/vue/24/solid';
import GroupMobileHeader from '../components/nav/GroupMobileHeader.vue';
import { useLayout } from '../shared';
import { ensureActiveSeason, ensureGroup, ensureScope, isScopeLoaded, scopeFor } from '../api/dataObjectStore';

type MemberFilter = 'all' | 'submitted' | 'unsubmitted'

interface UserPreferences {
    admin_announcement?: boolean;
    gameweek_created?: boolean;
    gameweek_deadline?: boolean;
    gameweek_finished?: boolean;
    predictions_reminder?: boolean;
    user_id: string;
    username: string;
    profile_picture_url: string;
    bg_colour: string;
}

const memberSearchQuery = ref<string>('');
const activeMemberFilter = ref<MemberFilter>('all');
const reminderDialog = ref(null);

const route = useRoute();
const { isMobileNav } = useLayout();

const groupId = computed(() => String(route.params.id || route.query.id || ''));

// Group + active gameweek usually come from the group page; the admin-only data is
// requested once the group says the user is an admin.
watch(groupId, (id) => {
    if (!id) return;
    ensureGroup(id);
    ensureActiveSeason(id);
}, { immediate: true });

const groupLoaded = computed(() => isScopeLoaded(DO.group, scopeFor.group(groupId.value).key));
const group = computed(() => groupLoaded.value ? groupDs.currentRecord : undefined);
const hasAccess = computed(() => !groupLoaded.value || !!group.value?.iAmAdmin);

watch(() => group.value?.iAmAdmin, (isAdmin) => {
    if (!isAdmin) return;
    ensureScope(DO.memberPredictionStatus, scopeFor.memberPredictionStatus(groupId.value));
    ensureScope(DO.groupNotificationPreferences, scopeFor.groupNotificationPreferences(groupId.value));
}, { immediate: true });

const isLoading = computed(() => !groupLoaded.value || (!!group.value?.iAmAdmin && (
    !isScopeLoaded(DO.memberPredictionStatus, scopeFor.memberPredictionStatus(groupId.value).key)
    || !isScopeLoaded(DO.groupNotificationPreferences, scopeFor.groupNotificationPreferences(groupId.value).key)
    || !isScopeLoaded(DO.seasonGameweeks, scopeFor.seasonData(groupId.value, null).key)
)));

const memberPredictionsStatus = computed(() => isLoading.value ? [] : memberPredictionStatusDs.data);
const unsubmittedMembers = computed(() => memberPredictionsStatus.value.filter(x => x.predictions_submitted < x.total_matches));
const activeGameweek = computed(() => isLoading.value ? undefined : seasonGameweeksDs.data.find(x => x.is_active));

/** One row per member with a column per notification type (allow_push). */
const preferencesGridData = computed<UserPreferences[]>(() => {
    if (isLoading.value) return [];
    const grid: Record<string, UserPreferences> = {};
    for (const pref of groupNotificationPreferencesDs.data) {
        const { user_id, username, type, allow_push, profile_picture_url, bg_colour } = pref;
        grid[user_id] ??= { user_id, username, profile_picture_url, bg_colour };
        grid[user_id][type] = allow_push;
    }
    return Object.values(grid);
});

const groupedMembers = computed(() => {
    let filtered = memberPredictionsStatus.value;

    if (activeMemberFilter.value === 'submitted') {
        filtered = filtered.filter(n => n.predictions_submitted === n.total_matches);
    } else if (activeMemberFilter.value === 'unsubmitted') {
        filtered = filtered.filter(n => n.predictions_submitted < n.total_matches);
    }

    if (memberSearchQuery.value.trim()) {
        const query = memberSearchQuery.value.trim().toLowerCase();
        filtered = filtered.filter(n => n.username?.toLowerCase().includes(query));
    }

    return filtered;
});

function setActiveFilter(filter: MemberFilter) {
    activeMemberFilter.value = filter;
}
</script>
