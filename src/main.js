import { createApp } from 'vue';
import { createHead } from '@vueuse/head';
import { Capacitor } from '@capacitor/core';
import './assets/tailwind.css';
import '@fortawesome/fontawesome-free/css/all.min.css';
import { userStore } from './store/userStore';
import { supabase } from './api/supabase';
import { initDataObjects } from './api/dataObjectStore';
import VueToastify from "vue3-toastify";
import PrimeVue from 'primevue/config';
import DatePicker from 'primevue/datepicker';
import '@primevue/themes/aura'
import 'primeicons/primeicons.css';


// The native apps never need zooming, and iOS otherwise zooms in when focusing an input with
// small text. The website keeps zoom for accessibility, so this is not set in index.html.
if (Capacitor.isNativePlatform()) {
  document
    .querySelector('meta[name="viewport"]')
    ?.setAttribute('content', 'width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no, viewport-fit=cover');
}

// Create a global auth state flag
let authInitialized = false;

// Initialize Supabase auth before mounting the app
async function initializeAuth() {
  try {
    // Set initial auth state via the userStore's init method
    await userStore.init();
    
    authInitialized = true;
    
    return true;
  } catch (error) {
    console.error('Failed to initialize authentication:', error);
    authInitialized = true; // Still mark as initialized to prevent hanging
    return false;
  }
}
async function bootstrap() {
  await initializeAuth();

  // Data objects must exist before any consumer module is evaluated, because consumers
  // call getDataObjectById() at module level. App and router (and with it every page) are
  // therefore imported only after the DataObjectManager has been initialised.
  await initDataObjects(supabase);

  const [{ default: App }, { default: router }] = await Promise.all([
    import('./App.vue'),
    import('./router'),
  ]);

  const app = createApp(App);
  const head = createHead();

  // Add a global property to check if auth is initialized
  app.config.globalProperties.$authInitialized = () => authInitialized;

  // Make auth state available in all components
  app.provide('userStore', userStore);

  app.use(head);
  app.use(VueToastify, {
    position: "top-center",
    duration: 3000,
    theme: "light",
  });
  app.use(PrimeVue, {
    ripple: true,
    unstyled: false
  });
  app.component('DatePicker', DatePicker);

  app.use(router);
  app.mount('#app');
}

bootstrap();
