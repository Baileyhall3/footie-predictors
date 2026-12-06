<template>
    <NoAccess v-if="!isAdmin && !loading" />
    <div v-else class="flex flex-col h-full">
        <GroupMobileHeader v-if="isMobileNav" />
        <div class="bg-white shadow rounded-xl p-6 max-w-2xl mx-auto">
            <LoadingScreen v-if="loading" />
            <h2 class="text-2xl font-semibold mb-4">Gameweek {{ gameweek?.week_number }} - Add Matches</h2>
            <!-- <p class="text-lg">Deadline: {{ DateUtils.toFullDateTime(gameweek?.deadline) }}</p> -->
            <div class="mb-8 mt-4" v-if="gameweek">
                <label class="block text-sm font-medium text-gray-700">Deadline</label>
                <div class="p-2 border border-gray-300 rounded-md">
                    <DatePicker 
                        v-model="gameweek.deadline" 
                        showIcon 
                        showTime
                        hourFormat="24"
                        dateFormat="dd/mm/yy"
                        class="w-full"
                        fluid
                        type="datetime-local"
                    />
                </div>
            </div>
    
            <AddMatches 
                :deadline="gameweek?.deadline"
                :selectedMatches="matches"
                @error-message="handleErrorMessage"
                @match-added="handleMatchAdded"
                @match-removed="handleApiMatchRemoved"
            />
        
            <div class="mt-4 mb-4" v-if="matches.length > 0">
                <p class="text-lg font-semibold">Matches</p>
                <MatchesCard 
                    :matches="matches"
                    canRemove
                    oneMatchPerRow
                    @match-removed="handleMatchRemoved"
                />
            </div>
        
            <p v-if="errorMessage" class="text-red-500 mt-3">{{ errorMessage }}</p>
    
            <div class="justify-between items-center flex gap-4">
                <button @click="cancelChanges" :disabled="!hasChanges" class="w-full bg-gray-300 text-gray-800 hover:bg-gray-400 py-2 rounded-md mt-4 disabled:opacity-50">
                    Cancel Changes
                </button>
                <button @click="doUpdates" :disabled="!hasChanges" class="w-full bg-green-600 hover:bg-green-700 text-white py-2 rounded-md mt-4 disabled:opacity-50">
                    Update Gameweek
                </button>
            </div>
        </div>
    </div>
</template>

<script lang="ts">
import { getDataObjectById } from 'supabase-dataobject-core';
import { DO } from '../api/dataObjectStore';

const gameweekDs = getDataObjectById<any>(DO.gameweek)!;
const groupDs = getDataObjectById<any>(DO.group)!;
const myGameweekMatchesDs = getDataObjectById<any>(DO.myGameweekMatches)!;
</script>

<script setup lang="ts">
import { ref, computed, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import LoadingScreen from '../components/LoadingScreen.vue';
import AddMatches from '../components/AddMatches.vue';
import MatchesCard from '../components/MatchesCard.vue';
import GroupMobileHeader from '../components/nav/GroupMobileHeader.vue';
import { useLayout } from '../shared';
import NoAccess from '../components/NoAccess.vue';
import { ensureGroup, ensureScope, findGameweek, isScopeLoaded, scopeFor } from '../api/dataObjectStore';
import type { Scope } from '../api/dataObjectStore';
import { addMatches, deleteMatches, updateGameweek } from '../api/actions';

const route = useRoute();
const router = useRouter();
const { isMobileNav } = useLayout();

/*
 * This page edits a working copy (deadline + match list) and only writes on "Update
 * Gameweek", so the copies below are plain objects, not the shared data object records.
 */
const gameweek = ref<any>(null);
const matches = ref<any[]>([]);
const errorMessage = ref('');
const hasChanges = ref(false);
const removedMatchesIds = ref<string[]>([]);
const originalDeadline = ref();
const saving = ref(false);

const gameweekId = computed(() => String(route.params.id || route.query.id || ''));
const matchesScope = ref<Scope>();

watch(gameweekId, (id) => {
    if (!id) return;
    matchesScope.value = scopeFor.gameweekMatches(id, findGameweek(id));
    ensureScope(DO.gameweek, scopeFor.gameweek(id));
    ensureScope(DO.myGameweekMatches, matchesScope.value);
}, { immediate: true });

const gameweekLoaded = computed(() => isScopeLoaded(DO.gameweek, scopeFor.gameweek(gameweekId.value).key));
const matchesLoaded = computed(() => isScopeLoaded(DO.myGameweekMatches, matchesScope.value?.key));
const gameweekRecord = computed(() => gameweekLoaded.value ? gameweekDs.currentRecord : undefined);

watch(() => gameweekRecord.value?.group_id, groupId => { if (groupId) ensureGroup(groupId); }, { immediate: true });
const groupLoaded = computed(() => !!gameweekRecord.value && isScopeLoaded(DO.group, scopeFor.group(gameweekRecord.value.group_id).key));

const loading = computed(() => !gameweekLoaded.value || !matchesLoaded.value || !groupLoaded.value || saving.value);
const isAdmin = computed(() => !!groupLoaded.value && !!groupDs.currentRecord?.iAmAdmin);

/** (Re)initialise the working copy from the loaded data. */
function resetWorkingCopy() {
    const record = gameweekRecord.value;
    if (!record) return;
    gameweek.value = { ...record };
    originalDeadline.value = record.deadline;
    matches.value = myGameweekMatchesDs.data
        .filter(m => m.gameweek_id === gameweekId.value)
        .map(m => ({ ...m }));
    removedMatchesIds.value = [];
    hasChanges.value = false;
}

watch([gameweekLoaded, matchesLoaded], ([gw, m]) => { if (gw && m) resetWorkingCopy(); }, { immediate: true });

watch(() => gameweek.value?.deadline, (newVal) => {
    if (gameweek.value && newVal != originalDeadline.value) {
        hasChanges.value = true;
    }
});

const minDateTime = computed(() => new Date(gameweek.value?.deadline));

async function doUpdates() {
    const deadline = new Date(gameweek.value.deadline);

    if (matches.value.some(match => new Date(match.match_time) < deadline)) {
        errorMessage.value = 'One or more matches have a match time before the gameweek deadline.';
        return;
    }

    saving.value = true;
    try {
        const { error: updateError } = await updateGameweek(gameweekRecord.value, { deadline });
        if (updateError) {
            errorMessage.value = `${updateError.message ?? updateError}`;
            return;
        }

        const { error: addError } = await addMatches(gameweekId.value, matches.value.filter(x => x.isNew));
        if (addError) {
            errorMessage.value = `${addError.message ?? addError}`;
            return;
        }

        const { error: deleteError } = await deleteMatches(removedMatchesIds.value);
        if (deleteError) {
            errorMessage.value = `${deleteError.message ?? deleteError}`;
            return;
        }

        errorMessage.value = '';
        hasChanges.value = false;
        router.push(`/group/${gameweekRecord.value.group_id}`);
    } finally {
        saving.value = false;
    }
}

const cancelChanges = () => {
    resetWorkingCopy();
}

const handleMatchAdded = (match: any) => {
    hasChanges.value = true;
}

const handleApiMatchRemoved = (apiMatchId: string) => {
    const match = matches.value.find(m => m.api_match_id === apiMatchId);
    if (match) {
        handleMatchRemoved(match.id, true);
    }
}

const handleMatchRemoved = (matchId: string, skipSplice: boolean = false) => {
    hasChanges.value = true;
    const matchIndex = matches.value.findIndex(m => m.id === matchId);

    if (matchIndex !== -1) {
        const match = matches.value[matchIndex];
        if (!match.isNew) {
            removedMatchesIds.value.push(match.id);
        }
        if (!skipSplice) {
            matches.value.splice(matchIndex, 1);
        }
    }
}

const handleErrorMessage = (errorMsg: string) => {
    errorMessage.value = errorMsg;
}
</script>
