import React from 'react';

// One conversation, two sides: a speech bubble that is half green, half white.
export const LogoMark = ({ size = 32, onPrimary = false, className = '' }) => (
  <svg width={size} height={size} viewBox="0 0 64 64" className={`shrink-0 ${className}`} aria-hidden="true">
    <path
      d="M14 5h36a9 9 0 0 1 9 9v26a9 9 0 0 1-9 9H32L18 60V49h-4a9 9 0 0 1-9-9V14a9 9 0 0 1 9-9Z"
      className={onPrimary ? 'fill-primary stroke-background' : 'fill-background stroke-primary'}
      strokeWidth="5"
      strokeLinejoin="round"
    />
    <path
      d="M32 5H14a9 9 0 0 0-9 9v26a9 9 0 0 0 9 9h4v11l14-11Z"
      className={onPrimary ? 'fill-background' : 'fill-primary'}
    />
  </svg>
);

export const Wordmark = ({ onPrimary = false, size = 26, className = '' }) => (
  <span className={`inline-flex items-center gap-2 ${className}`}>
    <LogoMark size={size} onPrimary={onPrimary} />
    <span
      className={`font-extrabold leading-none tracking-[-0.035em] ${onPrimary ? 'text-background' : 'text-primary'}`}
      style={{ fontSize: size * 0.88 }}
    >
      ForReal
    </span>
  </span>
);
