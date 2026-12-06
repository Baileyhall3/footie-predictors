import { reactive } from 'vue'
import { supabase } from '../api/supabase'
import { saveAuthState, clearAuthState } from '../utils/authPersistence'

/*
 * Auth / session only.
 *
 * Everything else that belongs to the signed-in user lives in data objects
 * (src/api/dataObjectStore.ts), loaded whenever the signed-in user changes:
 *   - profile ............ DO.myProfile (public_users)
 *   - groups ............. DO.userGroups
 *   - notifications ...... DO.myNotifications (+ realtime refresh)
 * Profile writes (username, colour, picture, favourite group) are in src/api/actions.ts.
 */

const state = reactive({
  user: null,
  session: null,
  loading: false,
  error: null,
  authReady: false
})

export const userStore = {
  // Getters
  get user() {
    return state.user
  },
  get session() {
    return state.session
  },
  get loading() {
    return state.loading
  },
  get error() {
    return state.error
  },
  get isAuthenticated() {
    return !!state.user
  },
  get authReady() {
    return state.authReady
  },

  // Methods
  async init() {
    try {
      const { data } = await supabase.auth.getSession()
      state.session = data.session
      state.user = data.session?.user || null
      state.authReady = true

      supabase.auth.onAuthStateChange((event, session) => {
        console.log('Auth state changed:', event)
        state.session = session
        state.user = session?.user ?? null
      });

      return { success: true }
    } catch (error) {
      console.error('Error initializing auth:', error)
      return { success: false, error }
    }
  },

  // Method to update session and user state
  updateAuthState(session) {
    state.session = session
    state.user = session?.user || null

    // Persist auth state to localStorage
    if (session) {
      saveAuthState(session)
    } else {
      clearAuthState()
    }
  },

  async signUp(email, password, username) {
    try {
      state.loading = true
      state.error = null

      const { data, error } = await supabase.auth.signUp({
        email,
        password
      })

      if (error) throw error

      // Create user profile in the users table
      if (data.user) {
        const { error: profileError } = await supabase.from('users').insert({
          id: data.user.id,
          email,
          username,
          password_hash: 'managed_by_supabase' // Supabase Auth handles password hashing
        })

        if (profileError) throw profileError
      }

      return { data, error: null }
    } catch (error) {
      state.error = error.message
      return { data: null, error }
    } finally {
      state.loading = false
    }
  },

  async signIn(email, password) {
    try {
      state.loading = true
      state.error = null

      if (!email) {
        state.error = 'Please enter your email address';
        return;
      }

      const { data, error } = await supabase.auth.signInWithPassword({
        email,
        password
      })

      if (error) throw error

      // The profile, groups and notifications load automatically once the auth state
      // changes (see initDataObjects in dataObjectStore.ts).
      return { data, error: null }
    } catch (error) {
      state.error = error.message
      return { data: null, error }
    } finally {
      state.loading = false
    }
  },

  async signOut() {
    try {
      state.loading = true
      state.error = null

      const { error } = await supabase.auth.signOut()

      if (error) throw error

      state.user = null
      state.session = null

      // Clear persisted auth state. The data objects are emptied by the auth listener in
      // dataObjectStore.ts, so no data leaks to the next user.
      clearAuthState()

      return { error: null }
    } catch (error) {
      state.error = error.message
      return { error }
    } finally {
      state.loading = false
    }
  },

  async resetPassword(email) {
    try {
      state.loading = true
      state.error = null

      if (!email) {
        state.error = 'Please enter your email address';
        return;
      }

      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: 'https://footiepredictors.com/reset-password',
      });

      if (error) throw error

      return { error: null }
    } catch (error) {
      state.error = error.message
      return { error }
    } finally {
      state.loading = false
    }
  },

  async updatePassword(newPassword) {
    try {
      state.loading = true;
      state.error = null;

      if (!newPassword) {
        state.error = 'Please enter password';
        return;
      }

      const { error } = await supabase.auth.updateUser({
        password: newPassword
      });

      if (error) throw error

      return { error: null }
    } catch (error) {
      state.error = error.message
      return { error }
    } finally {
      state.loading = false
    }
  },

  async deleteAccount() {
    state.loading = true;

    try {
      const { error } = await supabase.functions.invoke("delete-account")

      if (error) throw error

      await supabase.auth.signOut()
      return { error: null }
    } catch (error) {
      console.error(error);
      state.error = error;
      return { error }
    } finally {
      state.loading = false;
    }
  },

  clearError() {
    state.error = null
  }
}
