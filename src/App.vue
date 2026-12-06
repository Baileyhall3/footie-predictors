<template>
  <div class="h-screen bg-gray-100 flex flex-col">
    <!-- Loading Screen -->
    <LoadingScreen v-if="isLoading"/>
    
    <!-- Main App Content -->
    <template v-else>
      
      <!-- <MobileHeader /> -->
      <MobileHeader v-if="isMobileNav && !isGroupRoute && userStore.isAuthenticated" />

      <Header
        v-else-if="!isMobileNav || (!isGroupRoute && isMobile && userStore.isAuthenticated)"
        headerTitle="Footie Predictors"
      />
      <!-- Background Blur -->
      <div v-if="mobileNavControls.isOpen" class="fixed inset-0 bg-black bg-opacity-30 backdrop-blur-md z-40" @click="mobileNavControls.close"></div>

        <div
        :class="[
          'flex-1 overflow-y-auto',  
        ]"
      >
        <div class="h-full flex flex-col container mx-auto">
          <div class="flex-1  min-h-0">          <!-- ✅ min-h-0 -->
            <transition name="fade">
              <router-view v-if="isVisible" />
            </transition>
          </div>
        </div>
      </div>

      <!-- Bottom nav (mobile only) -->
      <BottomNav v-if="Capacitor.isNativePlatform() && userStore.isAuthenticated" />
    </template>
  </div>
  <Analytics mode="production" />
</template>

<script setup>
import { ref, onMounted, computed } from "vue";
import Header from "./components/Header.vue";
import LoadingScreen from "./components/LoadingScreen.vue";
import mobileNavControls from './shared';
import { userStore } from './store/userStore';
import { Analytics } from '@vercel/analytics/vue';
import { useWindowSize } from "@vueuse/core";
import BottomNav from "./components/nav/BottomNav.vue";
import { useNavigationMode } from "./shared";
import MobileHeader from "./components/nav/MobileHeader.vue";
import { Capacitor } from "@capacitor/core";
import { useRoute } from 'vue-router';
import { useLayout } from "./shared";

const route = useRoute()

const isVisible = ref(false);
const authInitialized = ref(false);

const isGroupRoute = computed(() => {
  return route.meta?.isGroupContext === true;
});

//         v-else-if="!Capacitor.isNativePlatform() || !isMobile || (!isGroupRoute && Capacitor.isNativePlatform() && userStore.isAuthenticated)"


// Computed property to determine if we should show the loading screen
const isLoading = computed(() => {
  // Show loading if auth is not initialized or content is not visible yet
  return !authInitialized.value || !isVisible.value;
});

const { isMobile, isMobileNav } = useLayout()

onMounted(async () => {
  try {
    console.log('App mounted, checking auth state...');
    
    // Check if auth is already initialized
    const checkAuth = () => {
      // We can use isAuthenticated which is a computed property
      // that will be true if user is not null
      const authStateResolved = userStore.isAuthenticated || 
                               (userStore.user === null && userStore.session === null);
      
      if (authStateResolved) {
        console.log('Auth state resolved:', userStore.isAuthenticated ? 'Authenticated' : 'Not authenticated');
        authInitialized.value = true;
      } else {
        console.log('Waiting for auth state to resolve...');
        setTimeout(checkAuth, 100);
      }
    };
    
    // Start checking auth state
    checkAuth();

    // The user's groups (userGroups data object) are loaded by initDataObjects() as soon
    // as a user is signed in; the app no longer waits for them before showing content.

    // Make content visible with a slight delay for smoother transitions
    setTimeout(() => {
      isVisible.value = true;
    }, 300);
  } catch (error) {
    console.error('Error initializing app:', error);
    // In case of error, still show the app to avoid blank screen
    authInitialized.value = true;
    isVisible.value = true;
  }
});

</script>

<style>
.fade-enter-active {
  transition: opacity 1s ease-out;
}
.fade-enter-from {
  opacity: 0;
}
.fade-enter-to {
  opacity: 1;
}
</style>
