<template>
    <GroupMobileHeader v-if="isMobileNav" :groupName="group.name" />
    <div class="container mx-auto px-4 py-8">
      <NoAccess v-if="!group?.iAmOwner && !loading" />
      <div v-else class="max-w-3xl mx-auto bg-white rounded-lg shadow-md overflow-hidden">
        <div class="bg-gradient-to-r from-green-600 to-green-800 px-6 py-8 text-white">
          <h1 class="text-3xl font-bold">{{ group.name }}</h1>
          <!-- <p v-if="admin" class="mt-2 text-green-100">
            Owner: {{ admin.username }}
          </p> -->
        </div>
  
        <div class="p-6">
          <LoadingScreen v-if="loading" />
  
          <div v-else class="space-y-6">
            <div class="border-b pb-6">
              <h2 class="text-xl font-semibold text-gray-800 mb-4">Group Information</h2>
              <form @submit.prevent="updateGroup" class="space-y-4" novalidate>
                <!-- Group Name -->
                <div>
                    <label class="block font-medium">Group Name</label>
                    <input
                      v-model="group.name"
                      type="text"
                      placeholder="Enter group name"
                      class="w-full border p-2 rounded-md"
                      required
                    />
                </div>

                <!-- Group Icon -->
                <div class="mt-4">
                  <label class="block font-medium">Group Icon</label>
                  <FileUpload 
                    :fileTypes="['image/png', 'image/jpeg']" 
                    :maxFileSizeMB="8" 
                    v-model="selectedFile" 
                    :currentFileUrl="group.icon_url"
                    @file-removed="handleFileRemoved"
                  />
                </div>

                <!-- Scoring -->
                <div>
                    <label class="block font-medium">Correct Result Points</label>
                    <input v-model.number="group.correct_result_points" type="number" min="0" class="w-full border p-2 rounded-md" disabled />
                </div>
                <div>
                    <label class="block font-medium">Exact Score Points</label>
                    <input v-model.number="group.exact_score_points" type="number" min="0" class="w-full border p-2 rounded-md" disabled />
                </div>
                <div>
                    <label class="block font-medium">Incorrect Result Points</label>
                    <input v-model.number="group.incorrect_points" type="number" class="w-full border p-2 rounded-md" disabled />
                </div>

                <!-- Privacy Setting -->
                <SelectInput selectLabel="Group Privacy" v-model="group.is_public" :options="[
                    { value: true, label: 'Public (Anyone can join)' },
                    { value: false, label: 'Private (Invite only)' }
                  ]" />

                <!-- PIN Section (Only Visible When Private) -->
                <div v-if="!group.is_public" class="mt-4">

                  <label class="block font-medium">
                    Group PIN
                  </label>

                  <!-- Status hint -->
                  <p class="text-sm text-gray-500 mt-1">
                    <span v-if="hasPin">
                      A PIN is currently set. Enter a new PIN below to replace it.
                    </span>
                    <span v-else>
                      No PIN is set. Please create one to make this group private.
                    </span>
                  </p>

                  <!-- PIN inputs -->
                  <div class="flex gap-2 justify-center mt-3">
                    <input
                      v-for="(digit, index) in pin"
                      :key="index"
                      ref="pinInputs"
                      type="number"
                      inputmode="numeric"
                      pattern="[0-9]*"
                      maxlength="1"
                      class="w-12 h-12 text-center border rounded-md text-xl font-bold"
                      v-model="pin[index]"
                      @input="handleInput(index, $event)"
                      @keydown.backspace="handleBackspace(index, $event)"
                    />
                  </div>

                  <!-- Helper text -->
                  <p class="text-xs text-gray-400 mt-2 text-center">
                    Leave blank to keep the existing PIN.
                  </p>

                </div>

                  <!-- Maximum Members -->
                  <div>
                      <label class="block font-medium">Max Members</label>
                      <input v-model.number="group.max_members" type="number" min="1" max="500" class="w-full border p-2 rounded-md" />
                  </div>

                  <!-- Group Description -->
                  <div>
                      <label class="block font-medium">Group Description</label>
                      <textarea v-model="group.description" rows="3" placeholder="Describe your group..." class="w-full border p-2 rounded-md"></textarea>
                  </div>

                  <!-- Error Message -->
                  <p v-if="errorMessage" class="text-red-500 text-center">{{ errorMessage }}</p>

                  <!-- Submit Button -->
                  <button type="submit" class="w-full bg-green-600 text-white py-2 rounded-md font-bold hover:bg-green-700">
                      {{ isSubmitting ? 'Updating...' : 'Update Group' }}
                  </button>
                </form>
            </div>
  
            <!-- Group Actions -->
            <div>
              <h2 class="text-xl font-semibold text-gray-800 mb-4">Actions</h2>
              <div class="space-y-3">
                <button 
                  @click="deleteGroup" 
                  class="w-full px-4 py-2 bg-red-600 text-white rounded hover:bg-red-700 transition flex items-center justify-center"
                >
                  Delete Group
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>

    <DeleteConfirm ref="deleteConfirm" title="Delete Group" message="Are you sure you want to delete this group?" />
  </template>

<script lang="ts">
import { getDataObjectById } from 'supabase-dataobject-core';
import { DO } from '../api/dataObjectStore';

const groupDs = getDataObjectById<any>(DO.group)!;
</script>

<script setup lang="ts">
import { ref, computed, watch, nextTick } from "vue";
import { useRoute, useRouter } from "vue-router";
import LoadingScreen from "../components/LoadingScreen.vue";
import DeleteConfirm from "../components/DeleteConfirm.vue";
import SelectInput from "../components/UI/SelectInput.vue";
import NoAccess from "../components/NoAccess.vue";
import FileUpload from "../components/UI/FileUpload.vue";
import { useLayout } from "../shared";
import GroupMobileHeader from "../components/nav/GroupMobileHeader.vue";
import { ensureGroup, isScopeLoaded, scopeFor } from "../api/dataObjectStore";
import { deleteGroup as deleteGroupAction, deleteGroupIcon, uploadGroupIcon } from "../api/actions";

const route = useRoute();
const router = useRouter();
const { isMobileNav } = useLayout();
const deleteConfirm = ref<InstanceType<typeof DeleteConfirm> | null>(null);

/*
 * The form edits a plain copy of the group (so unsaved edits never show up on the group
 * page), saved with groupDs.update(), which also refreshes the shared group record.
 */
const group = ref<{
  id?: string;
  name?: string;
  correct_result_points?: number;
  exact_score_points?: number;
  incorrect_points?: number;
  is_public?: boolean;
  pin_hash?: number | string | null;
  max_members?: number;
  member_count?: number;
  description?: string;
  icon_url?: string | null;
  iAmOwner?: boolean;
}>({});

const pin = ref(["", "", "", ""]);
const pinInputs = ref([]);
const errorMessage = ref('');
const isSubmitting = ref(false);
const deleting = ref(false);
const selectedFile = ref(null);
const hadIcon = ref<boolean>();
const hasPin = ref<boolean>(false);

const groupId = computed(() => String(route.params.id || route.query.id || ''));

watch(groupId, (id) => { if (id) ensureGroup(id); }, { immediate: true });

const groupLoaded = computed(() => isScopeLoaded(DO.group, scopeFor.group(groupId.value).key));
const loading = computed(() => !groupLoaded.value || deleting.value);

// Fill the form once the group is loaded (again when navigating to another group).
watch(() => groupLoaded.value ? groupDs.currentRecord : undefined, (record) => {
  if (!record) return;
  group.value = { ...record };
  hasPin.value = record.has_pin;
  hadIcon.value = !!record.icon_url;
  pin.value = ["", "", "", ""];
}, { immediate: true });

function handleFileRemoved() {
  group.value.icon_url = null;
}

// Handle typing a digit
const handleInput = (index, event) => {
  const value = event.target.value.replace(/\D/g, ""); // Allow only numbers
  pin.value[index] = value.substring(0, 1);

  if (value && index < 3) {
    nextTick(() => pinInputs.value[index + 1].focus());
  }

  updateGroupPin();
};

// Handle backspace key
const handleBackspace = (index, event) => {
  if (!pin.value[index] && index > 0) {
    pinInputs.value[index - 1].focus();
  }
};

// Update `pin_hash` when PIN changes
const updateGroupPin = () => {
  const pinValue = pin.value.join("");
  group.value.pin_hash = pinValue.length === 4 ? parseInt(pinValue, 10) : null;
};

// Reset PIN when switching to public
watch(() => group.value.is_public, (newVal) => {
  if (newVal) {
    pin.value = ["", "", "", ""];
    group.value.pin_hash = "";
  }
});

const updateGroup = async () => {
  errorMessage.value = '';

  if (group.value.name == '') {
    errorMessage.value = 'Please enter a name for your group.';
    return;
  }
  if (group.value.correct_result_points == null || group.value.exact_score_points == null || group.value.incorrect_points == null) {
    errorMessage.value = 'You are missing values for one or more of your scoring system options.';
    return;
  }
  if (!group.value.is_public && !hasPin.value && !group.value.pin_hash) {
    errorMessage.value = 'Please enter a PIN for your private group.';
    return;
  }
  if (group.value.max_members < group.value.member_count) {
    errorMessage.value = `There are currently ${group.value.member_count} members in your group. Maximum members cannot be lower than this.`;
    return;
  }

  if (group.value.is_public) {
    group.value.pin_hash = null;
  }

  isSubmitting.value = true;

  try {
    if ((hadIcon.value && selectedFile.value) || (hadIcon.value && !group.value.icon_url)) {
      const { error } = await deleteGroupIcon(group.value.id);
      if (error) throw new Error('Error deleting current group icon.');
    }

    if (selectedFile.value) {
      const { data: url, error } = await uploadGroupIcon(selectedFile.value, group.value.id);
      if (error) {
        console.error('Failed to upload icon:', error)
      } else {
        group.value.icon_url = url;
      }
    }

    const payload: any = {
      name: group.value.name,
      description: group.value.description,
      exact_score_points: group.value.exact_score_points,
      correct_result_points: group.value.correct_result_points,
      incorrect_points: group.value.incorrect_points,
      is_public: group.value.is_public,
      max_members: group.value.max_members,
      icon_url: group.value.icon_url,
    }
    // Only send a PIN when one was entered (or cleared for a public group); an untouched
    // PIN field must not overwrite the current PIN.
    if (group.value.pin_hash !== undefined && group.value.pin_hash !== '') {
      payload.pin_hash = group.value.pin_hash;
    }

    const ok = await groupDs.update(group.value.id, payload);
    if (!ok) throw new Error('Failed to update group.');

    router.push(`/group/${group.value.id}`);
  } catch (error: any) {
    errorMessage.value = error.message || 'Failed to update group.';
  } finally {
    isSubmitting.value = false;
  }
};

const deleteGroup = async () => {
  const confirmed = await deleteConfirm.value?.show();
  if (!confirmed) return;

  deleting.value = true;
  try {
    const { error } = await deleteGroupAction(groupId.value);
    if (error) {
      errorMessage.value = error.message || 'An error occurred while deleting the group';
      return;
    }
    router.push('/groups');
  } finally {
    deleting.value = false;
  }
};
</script>

<style scoped>
/* Optional: Make inputs look more interactive */
input:focus {
  border-color: #3b82f6;
  outline: none;
  box-shadow: 0 0 5px rgba(59, 130, 246, 0.5);
}
</style>