import React from 'react';

const TONES = {
  ivory: 'border-ivory bg-ivory text-primary',
  sage: 'border-sage bg-sage text-text',
  terracotta: 'border-terracotta bg-terracotta text-background',
  // The same prompt while it is only being offered, or when it is resting on ivory.
  'terracotta-outline': 'border-terracotta bg-background text-terracotta',
  white: 'border-background bg-background text-primary',
};

// A mark says something about an argument: it has a source, it leads its side,
// it has been questioned.
export const Mark = ({ tone = 'ivory', icon: Icon, className = '', children }) => (
  <span className={`inline-flex h-6 shrink-0 items-center gap-1 whitespace-nowrap rounded-chip border px-2 text-xs font-semibold ${TONES[tone]} ${className}`}>
    {Icon && <Icon size={13} strokeWidth={2.25} aria-hidden="true" />}
    {children}
  </span>
);
