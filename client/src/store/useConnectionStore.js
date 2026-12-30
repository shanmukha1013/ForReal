import { create } from 'zustand';

/*
 * ok       requests are being answered
 * slow     one has been waiting for a while: the host puts the server to sleep
 *          when nobody visits, and waking it takes up to a minute
 * down     the server could not be reached and is being tried again
 * offline  this device has no connection
 */
const useConnectionStore = create((set, get) => ({
  status: typeof navigator !== 'undefined' && navigator.onLine === false ? 'offline' : 'ok',
  setStatus: (status) => {
    if (get().status !== status) set({ status });
  },
}));

if (typeof window !== 'undefined') {
  window.addEventListener('offline', () => useConnectionStore.getState().setStatus('offline'));
  window.addEventListener('online', () => useConnectionStore.getState().setStatus('ok'));
}

export default useConnectionStore;
