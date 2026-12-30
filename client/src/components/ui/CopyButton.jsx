import React, { useEffect, useRef, useState } from 'react';
import { Link2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { DrawnCheck } from './DrawnCheck';

// Says "Copied" only once the clipboard has really been written, then goes
// back to its resting label by itself.
export const CopyButton = ({ text, label = 'Copy link', className = 'action' }) => {
  const [isCopied, setIsCopied] = useState(false);
  const timer = useRef(null);

  useEffect(() => () => clearTimeout(timer.current), []);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setIsCopied(true);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setIsCopied(false), 2000);
    } catch {
      toast.error('Your browser blocked copying. Copy the address from the address bar instead.');
    }
  };

  return (
    <button type="button" onClick={copy} className={className}>
      <span className="grid">
        <span className="btn-face !gap-1.5" data-shown={!isCopied} aria-hidden={isCopied}>
          <Link2 size={16} strokeWidth={2.25} aria-hidden="true" /> {label}
        </span>
        <span className="btn-face !gap-1.5 text-primary" data-shown={isCopied} aria-hidden={!isCopied}>
          {isCopied && <DrawnCheck size={16} />} Copied
        </span>
      </span>
      <span className="sr-only" role="status">{isCopied ? 'Link copied' : ''}</span>
    </button>
  );
};
