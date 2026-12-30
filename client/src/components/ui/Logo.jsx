import React from 'react';

// The FR mark: two letters, two sides, one conversation. The same shapes are
// used in public/favicon.svg, the app icons and the chat wallpaper.
export const BUBBLE = 'M17 1h30a16 16 0 0 1 16 16v26a16 16 0 0 1-16 16H22L5 63.5 8 55A16 16 0 0 1 1 43V17A16 16 0 0 1 17 1z';
export const LETTER_F = 'M10 14h20v8.6H19.5v4.6h9.2v8.3h-9.2V46H10z';
export const LETTER_R = 'M33 14h11c6.7 0 11 4.1 11 10.2 0 4.2-2 7.3-5.4 8.9L56 46H45.9L42.3 37V46H33zm9.3 8v5.4h1.4c1.7 0 2.7-1 2.7-2.7s-1-2.7-2.7-2.7z';

export const LogoMark = ({ size = 40, onPrimary = false, className = '' }) => (
  <svg viewBox="0 0 64 64" style={{ width: size, height: size }} className={`shrink-0 ${className}`} aria-hidden="true">
    <path d={BUBBLE} className={onPrimary ? 'fill-ivory' : 'fill-primary'} />
    <path d={LETTER_F} className={onPrimary ? 'fill-primary' : 'fill-background'} />
    <path d={LETTER_R} fillRule="evenodd" className={onPrimary ? 'fill-primary' : 'fill-ivory'} />
  </svg>
);
