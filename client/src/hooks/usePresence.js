import { useEffect, useState } from 'react';

// Keeps an element mounted long enough to play its closing animation.
export const usePresence = (isOpen, exitMs) => {
  const [isMounted, setIsMounted] = useState(isOpen);

  useEffect(() => {
    if (isOpen) {
      setIsMounted(true);
      return undefined;
    }
    const timer = setTimeout(() => setIsMounted(false), exitMs);
    return () => clearTimeout(timer);
  }, [isOpen, exitMs]);

  return { isMounted: isOpen || isMounted, isClosing: !isOpen && isMounted };
};
