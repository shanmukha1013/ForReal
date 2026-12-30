import axios from 'axios';
import useConnectionStore from '@/store/useConnectionStore';

const baseURL = import.meta.env.VITE_API_URL || '/api';
const TIMEOUT_MS = 70000; // a sleeping server holds the first request while it starts

const setConnection = (status) => useConnectionStore.getState().setStatus(status);
const isOffline = () => typeof navigator !== 'undefined' && navigator.onLine === false;
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Says "the server is waking up" when an answer takes unusually long.
const SLOW_AFTER_MS = 4000;
const watchSlowness = () => {
  const timer = setTimeout(() => {
    if (useConnectionStore.getState().status === 'ok') setConnection('slow');
  }, SLOW_AFTER_MS);
  return () => clearTimeout(timer);
};

// The server restarts on every deploy and sleeps when idle. Reads are tried
// again for about half a minute before anybody is told that it failed.
const RETRY_DELAYS_MS = [700, 1500, 3000, 5000, 8000, 10000];
const isUnreachable = (error) =>
  !axios.isCancel(error) && (!error.response || [502, 503, 504].includes(error.response.status));

// Once every retry is used up, look for the server quietly in the background;
// error screens reload themselves when it answers.
let heartbeat = null;
const startHeartbeat = () => {
  if (heartbeat) return;
  heartbeat = setInterval(async () => {
    const { status } = useConnectionStore.getState();
    if (status === 'down' && !document.hidden) {
      try {
        await axios.get('/health', { baseURL, timeout: TIMEOUT_MS });
        setConnection('ok');
      } catch {
        return;
      }
    }
    if (useConnectionStore.getState().status === 'ok') {
      clearInterval(heartbeat);
      heartbeat = null;
    }
  }, 8000);
};

const nextRetryDelay = (error, attempt) => {
  if (!isUnreachable(error) || isOffline()) return null;
  // A timeout already took over a minute: one more try is enough.
  if (error.code === 'ECONNABORTED' && attempt > 0) return null;
  return RETRY_DELAYS_MS[attempt] ?? null;
};

let accessToken = null;
const tokenListeners = new Set();

export const getAccessToken = () => accessToken;

export const setAccessToken = (token) => {
  accessToken = token;
  tokenListeners.forEach((listener) => listener(token));
};

export const onAccessTokenChange = (listener) => {
  tokenListeners.add(listener);
  return () => tokenListeners.delete(listener);
};

// Errors thrown by the client always carry a readable message and the HTTP
// status (0 for network failures).
export class ApiError extends Error {
  constructor(message, status = 0, data = null) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.data = data;
  }
}

const api = axios.create({
  baseURL,
  withCredentials: true, // sends the httpOnly refresh cookie
  timeout: TIMEOUT_MS,
});

// Refresh requests are deduplicated: concurrent 401s (or React StrictMode's
// double effects) share one in-flight refresh instead of racing each other,
// which previously revoked the session.
let refreshPromise = null;

const requestRefresh = async (attempt = 0) => {
  const stopWatching = watchSlowness();
  try {
    // No body: a JSON body would make the browser ask for permission first
    // (CORS preflight), and this is the request every visit waits for.
    const res = await axios.post('/auth/refresh', undefined, { baseURL, withCredentials: true, timeout: TIMEOUT_MS });
    setConnection('ok');
    return res;
  } catch (error) {
    stopWatching();
    const delay = nextRetryDelay(error, attempt);
    if (delay === null) {
      if (isUnreachable(error)) startHeartbeat();
      throw error;
    }
    setConnection('down');
    await wait(delay);
    // Safe to repeat: the server accepts the previous cookie for a minute.
    return requestRefresh(attempt + 1);
  } finally {
    stopWatching();
  }
};

// Resolves with { token, user }. `user` is missing on older servers.
export const restoreSession = () => {
  if (!refreshPromise) {
    refreshPromise = requestRefresh()
      .then((res) => {
        const { accessToken: token, user } = res.data?.data || {};
        if (!token) throw new ApiError('Session expired. Please sign in again.', 401);
        setAccessToken(token);
        return { token, user };
      })
      .catch((error) => {
        setAccessToken(null);
        throw error;
      })
      .finally(() => {
        refreshPromise = null;
      });
  }
  return refreshPromise;
};

export const refreshAccessToken = () => restoreSession().then(({ token }) => token);

const NO_REFRESH_PATHS = ['/auth/refresh', '/auth/login', '/auth/register', '/auth/logout'];

/*
 * `isPublic: true` marks reads that look the same for everybody. They are sent
 * without a token, so they neither wait for the session to be restored nor
 * trigger a preflight.
 */
api.interceptors.request.use(async (config) => {
  if (!config.isPublic) {
    // The page is drawn from the cache while the session is being restored;
    // its requests queue up here until there is a token to send.
    if (!accessToken && refreshPromise && !NO_REFRESH_PATHS.includes(config.url)) {
      await refreshPromise.catch(() => {});
    }
    if (accessToken) config.headers.Authorization = `Bearer ${accessToken}`;
  }
  // Uploads are allowed to take a while.
  if (!(config.data instanceof FormData)) config.stopWatching = watchSlowness();
  return config;
});

api.interceptors.response.use(
  (response) => {
    response.config.stopWatching?.();
    setConnection('ok');
    return response.data;
  },
  async (error) => {
    const original = error.config || {};
    const status = error.response?.status || 0;
    original.stopWatching?.();

    if (error.response && !isUnreachable(error)) setConnection('ok');
    else if (isOffline()) setConnection('offline');

    if (original.method === 'get') {
      const attempt = original._attempt || 0;
      const delay = nextRetryDelay(error, attempt);
      if (delay !== null) {
        setConnection('down');
        original._attempt = attempt + 1;
        await wait(delay);
        if (!original.signal?.aborted) return api(original);
      } else if (isUnreachable(error)) {
        startHeartbeat();
      }
    }

    if (status === 401 && !original._retry && !NO_REFRESH_PATHS.includes(original.url)) {
      original._retry = true;
      try {
        const token = await refreshAccessToken();
        original.headers = { ...original.headers, Authorization: `Bearer ${token}` };
        return api(original);
      } catch {
        // The session is gone: let the app clear its state (no network call).
        window.dispatchEvent(new Event('auth:unauthorized'));
        return Promise.reject(new ApiError('Your session expired. Please sign in again.', 401));
      }
    }

    let message = error.response?.data?.message;
    if (!message) {
      if (isOffline()) message = 'You’re offline. This will load when you’re connected again.';
      else if (error.code === 'ECONNABORTED') message = 'The server took too long to respond. Please try again.';
      else if (!error.response) message = 'Can’t reach ForReal right now. Please try again in a moment.';
      else message = 'Something went wrong. Please try again.';
    }
    return Promise.reject(new ApiError(message, status, error.response?.data));
  }
);

export const apiClient = {
  get: (url, config = {}) => api.get(url, config),
  post: (url, data, config = {}) => api.post(url, data, config),
  put: (url, data, config = {}) => api.put(url, data, config),
  delete: (url, config = {}) => api.delete(url, config),
  patch: (url, data, config = {}) => api.patch(url, data, config),
};

export default apiClient;
