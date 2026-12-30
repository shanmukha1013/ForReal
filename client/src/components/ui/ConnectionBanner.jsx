import React from 'react';
import useConnectionStore from '@/store/useConnectionStore';
import { usePresence } from '@/hooks/usePresence';
import { Spinner } from './Spinner';

const TEXT = {
  slow: 'Waking the server up. The first visit after a quiet spell can take up to a minute.',
  down: 'Reconnecting to ForReal. This page will update by itself.',
  offline: 'You’re offline. You can still read what was loaded before.',
};

// One place that explains a slow or lost connection, instead of an error on
// every part of the page.
export const ConnectionBanner = () => {
  const status = useConnectionStore((s) => s.status);
  const text = TEXT[status];
  const { isMounted, isClosing } = usePresence(Boolean(text), 160);
  const lastText = React.useRef(text);
  if (text) lastText.current = text;

  return (
    <div role="status" className="pointer-events-none fixed inset-x-0 top-0 z-[85] flex justify-center px-3 pt-[max(0.75rem,env(safe-area-inset-top))]">
      {isMounted && (
        <p className={`flex items-center gap-3 rounded-control bg-text px-4 py-2.5 text-sm font-medium text-background shadow-float transition-opacity ${isClosing ? 'opacity-0' : 'animate-sheet'}`}>
          {status !== 'offline' && <span aria-hidden="true" className="flex shrink-0"><Spinner size={16} className="!text-ivory" label="" /></span>}
          <span>{lastText.current}</span>
        </p>
      )}
    </div>
  );
};
