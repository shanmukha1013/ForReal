import { create } from 'zustand';
import apiClient, { onAccessTokenChange, restoreSession, setAccessToken } from '@/services/api';
import { socketService } from '@/services/socket';
import { scopeCache } from '@/lib/cache';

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

// Who was signed in last time, so the app can be drawn at once while the
// session is restored behind it. No email, no token: only what the page shows.
const USER_KEY = 'forreal:user';

const rememberedUser = {
  get: () => {
    try {
      const user = JSON.parse(window.localStorage.getItem(USER_KEY));
      return user?._id && user?.username ? user : null;
    } catch {
      return null;
    }
  },
  set: (user) => {
    try {
      if (user) {
        const { _id, username, role, profile, stats } = user;
        window.localStorage.setItem(USER_KEY, JSON.stringify({ _id, username, role, profile, stats }));
      } else {
        window.localStorage.removeItem(USER_KEY);
      }
    } catch {
      // Blocked storage only costs the head start.
    }
  },
};

const initialUser = sessionHint.get() ? rememberedUser.get() : null;
if (initialUser) scopeCache(initialUser._id);

const signedIn = (user) => {
  sessionHint.set(true);
  rememberedUser.set(user);
  scopeCache(user._id);
  return { user, status: 'authenticated' };
};

const useAuthStore = create((set, get) => ({
  user: initialUser,
  status: initialUser ? 'authenticated' : 'checking',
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
      set({ ...signedIn(user), isSubmitting: false });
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
      set({ ...signedIn(user), isSubmitting: false });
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
    rememberedUser.set(null);
    scopeCache(null);
    set({ user: null, status: 'guest', mayHaveSession: false, isSubmitting: false });
  },

  checkAuth: () => {
    // Deduplicated so StrictMode's double effect cannot race two refreshes.
    if (!checkPromise) {
      checkPromise = (async () => {
        try {
          const restored = await restoreSession();
          const user = restored.user || (await apiClient.get('/auth/me')).data;
          socketService.connect();
          set(signedIn(user));
        } catch (error) {
          const code = error?.status || error?.response?.status;
          if (code === 401 || code === 403) {
            get().clearSession();
          } else if (!get().user) {
            // Unreachable, and nobody to show: carry on as a guest, but keep
            // the hint, because the session may well still be there.
            setAccessToken(null);
            socketService.disconnect();
            set({ user: null, status: 'guest' });
          }
          // Unreachable with a remembered user: stay on the cached pages. The
          // next request that gets through restores the session.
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
    const user = {
      ...current,
      ...updates,
      profile: { ...(current.profile || {}), ...(updates.profile || {}) },
    };
    rememberedUser.set(user);
    set({ user });
  },
}));

// A session restored late (the server was asleep or unreachable at first)
// still gets its real-time connection.
onAccessTokenChange((token) => {
  if (token && useAuthStore.getState().status === 'authenticated') socketService.connect();
});

export default useAuthStore;
