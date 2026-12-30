import { useCallback, useEffect, useRef, useState } from 'react';

// Drives a button through idle → loading → success | error → idle.
// Success is only ever shown after the wrapped request resolves, and a second
// run is ignored while the first is still in flight.
export const useSubmitState = ({ successFor = 1600, errorFor = 2400 } = {}) => {
  const [state, setState] = useState('idle');
  const busyRef = useRef(false);
  const timerRef = useRef(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      clearTimeout(timerRef.current);
    };
  }, []);

  const settle = useCallback((next, delay) => {
    busyRef.current = false;
    if (!mountedRef.current) return;
    setState(next);
    timerRef.current = setTimeout(() => setState('idle'), delay);
  }, []);

  const run = useCallback(async (request) => {
    if (busyRef.current) return undefined;
    busyRef.current = true;
    clearTimeout(timerRef.current);
    setState('loading');
    try {
      const result = await request();
      settle('success', successFor);
      return result;
    } catch (error) {
      settle('error', errorFor);
      throw error;
    }
  }, [settle, successFor, errorFor]);

  return { state, run, isBusy: state === 'loading' };
};
