import { create } from 'zustand';
import apiClient, { refreshAccessToken, setAccessToken } from '@/services/api';
import { socketService } from '@/services/socket';

// status: 'checking' while the session is restored on load, then
// 'authenticated' or 'guest'. Form submissions use isSubmitting so the login
// form never unmounts mid-request.
let checkPromise = null;

// The session itself lives in an httpOnly cookie the page cannot read. This
// flag only remembers that somebody signed in here before, so first-time
// visitors are never held on a loading screen while a session that cannot
// exist is looked up (which can take a long time on a sleeping server).
const SESSION_HINT_KEY = 'forreal:has-session';

const sessionHint = {
  get: () => {
    try {
      return window.localStorage.getItem(SESSION_HINT_KEY) === '1';
    } catch {
      return true; // storage blocked: fall back to waiting for the server
    }
  },
  set: (value) => {
    try {
      if (value) window.localStorage.setItem(SESSION_HINT_KEY, '1');
      else window.localStorage.removeItem(SESSION_HINT_KEY);
    } catch {
      // Blocked storage only costs the shortcut above.
    }
  },
};

const useAuthStore = create((set, get) => ({
  user: null,
  status: 'checking',
  mayHaveSession: sessionHint.get(),
  isSubmitting: false,

  login: async (credentials) => {
    set({ isSubmitting: true });
    try {
      await checkPromise; // let a pending session check finish first
      const response = await apiClient.post('/auth/login', credentials);
      const { accessToken, ...user } = response.data;
      setAccessToken(accessToken);
      socketService.connect();
      sessionHint.set(true);
      set({ user, status: 'authenticated', isSubmitting: false });
      return response;
    } catch (error) {
      set({ isSubmitting: false });
      throw error;
    }
  },

  register: async (userData) => {
    set({ isSubmitting: true });
    try {
      await checkPromise; // let a pending session check finish first
      const response = await apiClient.post('/auth/register', userData);
      const { accessToken, ...user } = response.data;
      setAccessToken(accessToken);
      socketService.connect();
      sessionHint.set(true);
      set({ user, status: 'authenticated', isSubmitting: false });
      return response;
    } catch (error) {
      set({ isSubmitting: false });
      throw error;
    }
  },

  logout: async () => {
    try {
      await apiClient.post('/auth/logout');
    } catch {
      // Clearing local state below is what matters for the user.
    }
    get().clearSession();
  },

  // Local-only sign-out used when the server has already rejected the session.
  clearSession: () => {
    setAccessToken(null);
    socketService.disconnect();
    sessionHint.set(false);
    set({ user: null, status: 'guest', mayHaveSession: false, isSubmitting: false });
  },

  checkAuth: () => {
    // Deduplicated so StrictMode's double effect cannot race two refreshes.
    if (!checkPromise) {
      checkPromise = (async () => {
        try {
          await refreshAccessToken();
          const response = await apiClient.get('/auth/me');
          socketService.connect();
          sessionHint.set(true);
          set({ user: response.data, status: 'authenticated' });
        } catch (error) {
          setAccessToken(null);
          socketService.disconnect();
          // Forget the hint only when the server said the session is over,
          // not when it could not be reached.
          const status = error?.status || error?.response?.status;
          if (status === 401 || status === 403) sessionHint.set(false);
          set({ user: null, status: 'guest' });
        } finally {
          checkPromise = null;
        }
      })();
    }
    return checkPromise;
  },

  // Patch the signed-in user after profile edits without a network round-trip.
  updateUser: (updates) => {
    const current = get().user;
    if (!current) return;
    set({
      user: {
        ...current,
        ...updates,
        profile: { ...(current.profile || {}), ...(updates.profile || {}) },
      },
    });
  },
}));

export default useAuthStore;
