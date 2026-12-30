import React, { useId } from 'react';

const HEART = 'M12 20.6 4.3 13a5.1 5.1 0 0 1 7.2-7.2l.5.5.5-.5a5.1 5.1 0 0 1 7.2 7.2Z';

// Liking fills the heart from the bottom with a passing wave; unliking drains it.
export const LiquidHeart = ({ filled, size = 18 }) => {
  const clipId = `heart${useId().replace(/[^a-z0-9]/gi, '')}`;
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" className="shrink-0" aria-hidden="true">
      <defs>
        <clipPath id={clipId}><path d={HEART} /></clipPath>
      </defs>
      <g clipPath={`url(#${clipId})`}>
        <g className="liquid" data-filled={Boolean(filled)}>
          <path
            className="liquid-wave"
            d="M-24 4q3-3 6 0t6 0 6 0 6 0 6 0 6 0 6 0 6 0 6 0V32H-24Z"
            fill="currentColor"
          />
        </g>
      </g>
      <path d={HEART} fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinejoin="round" />
    </svg>
  );
};
