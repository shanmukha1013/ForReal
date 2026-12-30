import React from 'react';
import { LogoMark } from './Logo';

export const Spinner = ({ size = 20, className = '', label = 'Loading' }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    className={`animate-spin text-primary ${className}`}
    role="status"
    aria-label={label}
  >
    <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeOpacity="0.2" strokeWidth="3" />
    <path d="M21 12a9 9 0 0 0-9-9" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
  </svg>
);

// Shown only while a session is restored or a route's code is fetched. The
// short delay keeps it from flashing on fast connections.
export const Loader = ({ label = 'Loading' }) => (
  <div className="fixed inset-0 z-[60] flex flex-col items-center justify-center gap-5 bg-background" role="status" aria-live="polite">
    <div className="flex animate-fade flex-col items-center gap-5 [animation-delay:200ms]">
      <LogoMark size={44} />
      <span className="relative block h-[3px] w-24 overflow-hidden rounded-full bg-tint-strong">
        <span className="absolute inset-y-0 w-2/5 rounded-full bg-primary animate-[sweep_1.1s_ease-in-out_infinite]" />
      </span>
    </div>
    <span className="sr-only">{label}</span>
  </div>
);
