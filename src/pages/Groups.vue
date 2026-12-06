<template>
  <LoadingScreen v-if="isLoading" />
  <MainContent v-else>
    <div class="mb-6">
      <div class="flex flex-col md:flex-row md:items-center md:justify-between gap-4 mb-4">
        <div class="flex gap-2 flex-wrap">
          <div class="flex justify-between items-center">
              <h2 class="text-2xl font-bold">Your Groups</h2>
              <div class="ms-2">
                <router-link to="/create-group">
                    <AddBtn title="Create a new group" />
                </router-link>
              </div>
          </div>
        </div>
        <SearchBar2 v-model="searchQuery" placeholder="Search for group..." />
      </div>
        
        <div v-if="userGroups.length > 0" class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            <GroupCard v-for="group in userGroups" :key="group.id" :group="group" />
        </div>
        <!-- <div v-else class="bg-white rounded-lg shadow p-6 text-center">
          <p class="text-gray-500">You are not a member of any groups.</p>
        </div> -->
        <div v-else class="bg-white rounded-xl shadow p-10 text-center text-gray-500 mt-4 border border-dashed border-gray-300">
            <div class="text-4xl mb-4">🤷‍♂️</div>
            <p class="text-lg font-medium mb-2">You're not part of any groups yet!</p>
            <p class="text-sm text-gray-400">Join or 
                <router-link to="/create-group" class="text-blue-600 hover:underline">
                    create a group
                </router-link> 
                to start tracking your stats.
            </p>
        </div>
    </div>

    <div class="mb-6" v-if="publicGroups.length > 0">
        <div class="flex justify-between items-center mb-4">
            <h2 class="text-2xl font-bold">Public Groups</h2>
        </div>
        <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            <GroupCard v-for="group in publicGroups" :key="group.id" :group="group" />
        </div>
    </div>

    <div class="mb-6" v-if="privateGroups.length > 0">
        <div class="flex justify-between items-center mb-4">
            <h2 class="text-2xl font-bold">Private Groups</h2>
        </div>
        <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            <GroupCard v-for="group in privateGroups" :key="group.id" :group="group" />
        </div>
    </div>
  </MainContent>
</template>

<script lang="ts">
import { getDataObjectById } from 'supabase-dataobject-core';
import { DO } from '../api/dataObjectStore';

const allGroupsDs = getDataObjectById<any>(DO.allGroups)!;
</script>

<script setup lang="ts">
import { ref, computed } from "vue";
import GroupCard from "../components/GroupCard.vue";
import { userStore } from "../store/userStore";
import LoadingScreen from "../components/LoadingScreen.vue";
import type { Group } from "../types";
import { AddBtn } from "../components/UI/buttons";
import { SearchBar2 } from '../components/UI/input';
import MainContent from "../components/layout/MainContent.vue";
import { ensureScope, isScopeLoaded, scopeFor } from "../api/dataObjectStore";

const searchQuery = ref<string>('');

if (userStore.isAuthenticated) ensureScope(DO.allGroups, scopeFor.allGroups());

const isLoading = computed(() => userStore.isAuthenticated && !isScopeLoaded(DO.allGroups, scopeFor.allGroups().key));

const filteredGroups = computed<Group[]>(() => {
  if (isLoading.value) return [];
  const query = searchQuery.value.trim().toLowerCase();
  return query
    ? allGroupsDs.data.filter(x => x.name.toLowerCase().includes(query))
    : allGroupsDs.data;
});

const userGroups = computed(() => filteredGroups.value.filter(x => x.iAmMember && !x.joinRequestSent));
const publicGroups = computed(() => filteredGroups.value.filter(x => x.is_public && !x.iAmMember));
const privateGroups = computed(() => filteredGroups.value.filter(x => !x.is_public && (!x.iAmMember || x.joinRequestSent)));
</script>
