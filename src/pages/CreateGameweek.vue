<template>
  <NoAccess v-if="!isAdmin && !loading" />
  <div v-else class="flex flex-col h-full">
    <GroupMobileHeader :groupId="groupId" v-if="isMobileNav" />
    <div class="bg-white shadow rounded-xl p-6 max-w-2xl mx-auto">
      <LoadingScreen v-if="loading" />
  
      <h2 class="text-2xl font-semibold mb-4">Gameweek {{ weekNumber }}</h2>
      <!-- <span class="text-lg"><span class="font-semibold">Step 1:</span> Set a deadline for the gameweek. This will be the cut-off time for predictions to be made.</span> -->

      <div class="mb-8 mt-4">
        <label class="block text-sm font-medium text-gray-700">Deadline</label>
        <div class="p-2 border border-gray-300 rounded-md">
            <DatePicker 
                v-model="deadline" 
                showIcon 
                showTime
                hourFormat="24"
                dateFormat="dd/mm/yy"
                class="w-full"
                :minDate="minDateTime"
                fluid
                hideOnDateTimeSelect
            />
        </div>
      </div>

      <div class="mb-4 mt-4 flex items-center">
          <input type="checkbox" id="setActive" v-model="setActive" class="mr-2">
          <label for="setActive" class="text-sm font-medium text-gray-700">Set Active</label>
      </div>
      <p v-if="setActive" class="text-gray-600 text-sm">A group can only have 1 active gameweek. Setting this gameweek as active will end the current active gameweek.</p>
  
      <div v-if="deadline" class="border-t mt-4">
        <AddMatches 
          :deadline="deadline"
          :selectedMatches="selectedMatches"
          @error-message="handleErrorMessage"
        />
    
        <!-- Added Matches List -->
        <div class="mt-4 mb-4" v-if="selectedMatches.length > 0">
          <p class="text-lg font-semibold">Matches</p>
          <MatchesCard 
              :matches="selectedMatches"
              canRemove
              oneMatchPerRow
              @match-removed="handleMatchRemoved"
          />
        </div>
    
        <p v-if="errorMessage" class="text-red-500 mt-3">{{ errorMessage }}</p>
  
        <button v-if="selectedMatches.length > 0" @click="createGameweek" class="w-full bg-green-600 text-white py-2 rounded-md">Create Gameweek</button>
      </div>
    </div>
  </div>
</template>
  
<script>
import { getDataObjectById } from 'supabase-dataobject-core';
import { DO } from '../api/dataObjectStore';

const groupDs = getDataObjectById(DO.group);
const seasonGameweeksDs = getDataObjectById(DO.seasonGameweeks);
</script>

<script setup>
import { ref, computed, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import LoadingScreen from "../components/LoadingScreen.vue";
import MatchesCard from '../components/MatchesCard.vue';
import AddMatches from '../components/AddMatches.vue';
import NoAccess from '../components/NoAccess.vue';
import GroupMobileHeader from '../components/nav/GroupMobileHeader.vue';
import { useLayout } from '../shared';
import { ensureActiveSeason, ensureGroup, isScopeLoaded, scopeFor } from '../api/dataObjectStore';
import { createGameweek as createGameweekAction } from '../api/actions';

const route = useRoute();
const router = useRouter();
const { isMobileNav } = useLayout();

const groupId = computed(() => String(route.params.id || ''));
const deadline = ref('');
const selectedMatches = ref([]);
const setActive = ref(true);
const submitting = ref(false);
const errorMessage = ref();

// Group (admin rights) and the active season's gameweeks (next week number); usually
// already loaded by the group page this is opened from.
watch(groupId, (id) => {
  if (!id) return;
  ensureGroup(id);
  ensureActiveSeason(id);
}, { immediate: true });

const dataLoaded = computed(() =>
  isScopeLoaded(DO.group, scopeFor.group(groupId.value).key)
  && isScopeLoaded(DO.groupMembers, scopeFor.groupMembers(groupId.value).key)
  && isScopeLoaded(DO.seasonGameweeks, scopeFor.seasonData(groupId.value, null).key)
);
const loading = computed(() => !dataLoaded.value || submitting.value);
const isAdmin = computed(() => dataLoaded.value && !!groupDs.currentRecord?.iAmAdmin);
const weekNumber = computed(() => (dataLoaded.value ? seasonGameweeksDs.data.length : 0) + 1);

const minDateTime = computed(() => new Date());

const handleMatchRemoved = (matchId) => {
  const matchIndex = selectedMatches.value.findIndex(m => m.id === matchId);
  if (matchIndex !== -1) {
    selectedMatches.value.splice(matchIndex, 1);
  }
}

const handleErrorMessage = (errorMsg) => {
  errorMessage.value = errorMsg;
}

const createGameweek = async () => {
  if (!deadline.value) {
    errorMessage.value = 'Please enter a deadline for the gameweek.';
    return;
  }
  if (selectedMatches.value.length === 0) {
    errorMessage.value = 'Please add some matches to the gameweek.'
    return;
  }

  const hasInvalidMatchTime = selectedMatches.value.some(match => new Date(match.match_time) < new Date(deadline.value));
  if (hasInvalidMatchTime) {
    errorMessage.value = 'One or more matches have a match time before the gameweek deadline.';
    return;
  }

  submitting.value = true;
  try {
    const { error } = await createGameweekAction(groupId.value, weekNumber.value, deadline.value, setActive.value, selectedMatches.value);
    if (error) {
      errorMessage.value = 'An error occurred while creating the gameweek. Please try again.';
      return;
    }
    router.push(`/group/${groupId.value}`);
  } finally {
    submitting.value = false;
  }
};
</script>

<style>
:root {
    --time-picker-padding: 1rem; /* 16px */
    --time-picker-gap: 0.5rem; /* 8px */
    --p-datepicker-time-picker-button-gap: 0.25rem;
    --p-datepicker-time-picker-padding: 1rem;
    --p-datepicker-time-picker-gap: 0.25rem;
    --p-datepicker-title-gap: 0.5rem;
    --p-datepicker-panel-padding: 0.5rem;
}
</style>