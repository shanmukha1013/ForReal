import React, { useEffect, useState } from 'react';
import { ImageOff } from 'lucide-react';
import { Spinner } from '@/components/ui';
import { knownUrl, loadMedia } from './mediaCache';

// The object URL of an attachment: { url, failed, retry }.
export const useMediaUrl = (media, enabled = true) => {
  const [state, setState] = useState(() => ({ id: media?.id, url: media?.url || knownUrl(media?.id), failed: false }));
  const [attempt, setAttempt] = useState(0);
  const id = media?.id;
  const url = media?.url || (state.id === id ? state.url : knownUrl(id));

  useEffect(() => {
    if (!enabled || !id || url) return undefined;
    let cancelled = false;
    loadMedia(id)
      .then((loaded) => !cancelled && setState({ id, url: loaded, failed: false }))
      .catch(() => !cancelled && setState({ id, url: null, failed: true }));
    return () => {
      cancelled = true;
    };
  }, [id, url, enabled, attempt]);

  return {
    url,
    failed: state.failed && !url,
    retry: () => {
      setState({ id, url: null, failed: false });
      setAttempt((n) => n + 1);
    },
  };
};

// Reserves the picture's shape before it arrives, so nothing jumps.
export const MediaImage = ({ media, alt, onOpen }) => {
  const { url, failed, retry } = useMediaUrl(media);
  const ratio = media.width && media.height ? Math.min(Math.max(media.width / media.height, 0.6), 1.9) : 4 / 3;
  return (
    <button
      type="button"
      onClick={failed ? retry : () => url && onOpen(url)}
      className="relative block w-[min(20rem,64vw)] overflow-hidden rounded-[0.5rem] bg-tint-strong focus-visible:outline-offset-0"
      style={{ aspectRatio: ratio }}
      aria-label={failed ? 'The photo didn’t load. Try again' : `Open ${alt}`}
    >
      {url
        ? <img src={url} alt={alt} className="h-full w-full object-cover" draggable={false} />
        : (
          <span className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-sm text-muted">
            {failed ? <><ImageOff size={24} aria-hidden="true" /> Tap to try again</> : <Spinner size={26} label="Loading photo" />}
          </span>
        )}
    </button>
  );
};
