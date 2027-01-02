import React from 'react';
import { Share2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import { CopyButton } from './CopyButton';

// Phones get their own share sheet; everywhere else copying is quicker.
export const ShareLink = ({ url, title, label = 'Share', className = 'post-action' }) => {
  const isTouch = useMediaQuery('(pointer: coarse)');
  if (!isTouch || !navigator.share) return <CopyButton text={url} iconOnly className={className} />;

  const share = async () => {
    try {
      await navigator.share({ title, url });
    } catch (error) {
      if (error?.name !== 'AbortError') toast.error('Sharing didn’t work. Try again.');
    }
  };
  return (
    <button type="button" onClick={share} className={className} aria-label={label} title="Share">
      <Share2 size={18} aria-hidden="true" />
    </button>
  );
};
