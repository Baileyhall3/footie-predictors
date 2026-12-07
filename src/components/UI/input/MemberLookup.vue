<template>
    <div ref="root" class="relative inline-block">
        <button
            type="button"
            @click="toggle"
            class="flex items-center gap-1 text-sm px-3 py-1 border border-gray-300 rounded-md bg-white hover:bg-gray-50 transition max-w-[12rem]"
        >
            <template v-if="selectedMember">
                <MemberAvatar :member="selectedMember" class="w-5 h-5 text-xs me-1" />
                <span class="truncate">{{ selectedMember.username }}</span>
            </template>
            <span v-else class="truncate text-gray-500">{{ props.placeholder }}</span>
            <ChevronDownIcon class="size-4 flex-shrink-0 text-gray-500" />
        </button>

        <div
            v-if="isOpen"
            class="absolute mt-1 z-20 bg-white border border-gray-300 rounded-md shadow-md"
            :style="{ left: `${menuLeft}px`, width: `${menuWidth}px` }"
        >
            <div class="p-2 border-b border-gray-200">
                <input
                    ref="searchInput"
                    v-model="search"
                    type="text"
                    placeholder="Search members..."
                    class="w-full text-sm px-2 py-1 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-300"
                    @keydown.esc="close"
                    @keydown.enter.prevent="filteredMembers.length === 1 && select(filteredMembers[0])"
                />
            </div>
            <ul class="max-h-60 overflow-auto py-1">
                <li
                    v-for="member in filteredMembers"
                    :key="member.user_id"
                    @click="select(member)"
                    class="flex items-center gap-2 px-3 py-2 text-sm cursor-pointer hover:bg-gray-100"
                    :class="{ 'bg-blue-100': member.user_id === props.modelValue }"
                >
                    <MemberAvatar :member="member" class="w-6 h-6 text-sm" />
                    <span class="truncate">{{ member.username }}</span>
                </li>
                <li v-if="filteredMembers.length === 0" class="px-3 py-2 text-sm text-gray-500">
                    No members found
                </li>
            </ul>
        </div>
    </div>
</template>

<script setup lang="ts">
/**
 * Searchable single-select lookup of group members. v-model is the selected user_id.
 * Emits `close` with whether a member was picked, so callers can react to the lookup
 * being dismissed without a selection.
 */
import { computed, defineComponent, h, nextTick, onMounted, onUnmounted, ref } from 'vue';
import type { PropType } from 'vue';
import { ChevronDownIcon } from '@heroicons/vue/24/solid';

export interface MemberLookupOption {
    user_id: string;
    username: string;
    profile_picture_url?: string | null;
    bg_colour?: string | null;
}

/** Profile picture, or the username's first letter on the member's colour. Size via class. */
const MemberAvatar = defineComponent({
    props: { member: { type: Object as PropType<MemberLookupOption>, required: true } },
    setup(props) {
        return () => props.member.profile_picture_url
            ? h('span', { class: 'flex-shrink-0 rounded-full overflow-hidden' }, [
                h('img', { src: props.member.profile_picture_url, alt: '', class: 'object-cover w-full h-full' }),
            ])
            : h('span', {
                class: 'flex-shrink-0 flex items-center justify-center rounded-full text-white font-medium',
                style: { backgroundColor: props.member.bg_colour || '#ccc' },
            }, props.member.username.charAt(0).toUpperCase());
    },
});

/** Gap kept between the menu and the screen edges. */
const EDGE = 8;
const MENU_WIDTH = 240;

const props = withDefaults(defineProps<{
    members: MemberLookupOption[];
    modelValue: string | null;
    placeholder?: string;
}>(), {
    placeholder: 'Select member',
});

const emit = defineEmits<{
    (e: 'update:modelValue', userId: string): void;
    (e: 'close', selected: boolean): void;
}>();

const root = ref<HTMLElement | null>(null);
const searchInput = ref<HTMLInputElement | null>(null);
const isOpen = ref(false);
const search = ref('');
const menuLeft = ref(0);
const menuWidth = ref(MENU_WIDTH);

/**
 * Places the menu (relative to the button) so it stays on screen: right-aligned with the
 * button where it fits, otherwise shifted right / narrowed to fit the viewport.
 */
function positionMenu() {
    if (!root.value) return;
    const rect = root.value.getBoundingClientRect();
    const viewport = document.documentElement.clientWidth;
    const width = Math.min(MENU_WIDTH, viewport - EDGE * 2);
    let left = rect.right - width;                                  // right-aligned
    left = Math.max(EDGE, Math.min(left, viewport - EDGE - width)); // clamp to the screen
    menuWidth.value = width;
    menuLeft.value = left - rect.left;
}

const selectedMember = computed(() => props.members.find(m => m.user_id === props.modelValue));

const filteredMembers = computed(() => {
    const query = search.value.trim().toLowerCase();
    const members = [...props.members].sort((a, b) => a.username.localeCompare(b.username));
    return query ? members.filter(m => m.username.toLowerCase().includes(query)) : members;
});

/**
 * Opens on the next task, so a click elsewhere that triggered this (e.g. the caller's
 * own button) doesn't reach the outside-click handler and close it straight away.
 */
function open() {
    setTimeout(async () => {
        if (isOpen.value) return;
        search.value = '';
        positionMenu();
        isOpen.value = true;
        await nextTick();
        searchInput.value?.focus();
    });
}

function close(selected = false) {
    if (!isOpen.value) return;
    isOpen.value = false;
    emit('close', selected);
}

function toggle() {
    isOpen.value ? close() : open();
}

function select(member: MemberLookupOption) {
    emit('update:modelValue', member.user_id);
    close(true);
}

function onDocumentClick(event: MouseEvent) {
    if (isOpen.value && root.value && !root.value.contains(event.target as Node)) close();
}

function onResize() {
    if (isOpen.value) positionMenu();
}

onMounted(() => {
    document.addEventListener('click', onDocumentClick);
    window.addEventListener('resize', onResize);
});
onUnmounted(() => {
    document.removeEventListener('click', onDocumentClick);
    window.removeEventListener('resize', onResize);
});

defineExpose({ open, close });
</script>
