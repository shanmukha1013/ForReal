import { useEffect, useRef } from 'react';
import useConnectionStore from '@/store/useConnectionStore';

// Runs `callback` when the server or the network comes back after an outage.
export const useOnReconnect = (callback) => {
  const callbackRef = useRef(callback);
  useEffect(() => {
    callbackRef.current = callback;
  });
  useEffect(() => useConnectionStore.subscribe((state, previous) => {
    if (state.status === 'ok' && (previous.status === 'down' || previous.status === 'offline')) callbackRef.current?.();
  }), []);
};
