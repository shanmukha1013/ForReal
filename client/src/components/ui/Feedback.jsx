import React, { useEffect, useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import { useOnReconnect } from '@/hooks/useOnReconnect';
import { Button } from './Button';

// Two empty speech bubbles, one for each side of a conversation nobody has
// started yet.
const QuietIllustration = () => (
  <svg width="104" height="64" viewBox="0 0 104 64" fill="none" aria-hidden="true">
    <path d="M10 3h34a7 7 0 0 1 7 7v22a7 7 0 0 1-7 7H24L13 50V39h-3a7 7 0 0 1-7-7V10a7 7 0 0 1 7-7Z" className="fill-sage" />
    <path
      d="M60 15h34a7 7 0 0 1 7 7v22a7 7 0 0 1-7 7h-3v10L80 51H60a7 7 0 0 1-7-7V22a7 7 0 0 1 7-7Z"
      className="fill-background stroke-sage"
      strokeWidth="2.5"
      strokeLinejoin="round"
    />
  </svg>
);

export const EmptyState = ({ title, children, action, className = '' }) => (
  <div className={`flex flex-col items-center px-6 py-14 text-center ${className}`}>
    <QuietIllustration />
    <h2 className="mt-5 text-xl">{title}</h2>
    {children && <p className="mt-1.5 max-w-sm text-pretty text-[0.9375rem] text-muted">{children}</p>}
    {action && <div className="mt-5">{action}</div>}
  </div>
);

// Loads again by itself when the connection comes back.
const RetryOnReconnect = ({ onRetry }) => {
  useOnReconnect(onRetry);
  return null;
};

export const ErrorState = ({ title = 'Something went wrong on our side.', message, onRetry, className = '' }) => (
  <div role="alert" className={`flex flex-col items-center px-6 py-12 text-center ${className}`}>
    <AlertTriangle size={26} strokeWidth={2} className="text-text" aria-hidden="true" />
    <h2 className="mt-3 text-xl">{title}</h2>
    {message && <p className="mt-1.5 max-w-sm text-pretty text-[0.9375rem] text-muted">{message}</p>}
    {onRetry && <RetryOnReconnect onRetry={onRetry} />}
    {onRetry && <Button variant="secondary" size="sm" onClick={onRetry} className="mt-5">Try again</Button>}
  </div>
);

// A form-level problem, next to the button that caused it.
export const FormAlert = ({ children }) => (
  children ? (
    <p role="alert" className="flex items-start gap-2 rounded-control border border-text px-3.5 py-3 text-sm font-medium text-text">
      <AlertTriangle size={17} strokeWidth={2.25} className="mt-0.5 shrink-0" aria-hidden="true" />
      <span>{children}</span>
    </p>
  ) : null
);

const HANDOFF_MS = 260;

// Cross-fades a skeleton into the content it stands for. The skeleton is laid
// over the incoming content, so the page only ever takes the content's height.
export const Handoff = ({ isLoading, skeleton, label = 'Loading', children }) => {
  const [stage, setStage] = useState(isLoading ? 'loading' : 'settled');
  const [wasLoading, setWasLoading] = useState(isLoading);

  if (wasLoading !== isLoading) {
    setWasLoading(isLoading);
    setStage(isLoading ? 'loading' : 'handing-off');
  }

  useEffect(() => {
    if (stage !== 'handing-off') return undefined;
    const timer = setTimeout(() => setStage('settled'), HANDOFF_MS);
    return () => clearTimeout(timer);
  }, [stage]);

  if (stage === 'loading') {
    return (
      <div role="status">
        <span className="sr-only">{label}</span>
        <div aria-hidden="true">{skeleton}</div>
      </div>
    );
  }
  return (
    <div className="handoff">
      <div className={stage === 'handing-off' ? 'handoff-in' : undefined}>{children}</div>
      {stage === 'handing-off' && <div className="handoff-out" aria-hidden="true">{skeleton}</div>}
    </div>
  );
};

export const PageHeader = ({ title, description, actions, hideActionsOnMobile = false }) => (
  <header className="-mx-4 -mt-4 mb-4 flex min-h-[3.6rem] items-center justify-between gap-4 border-b border-line bg-background px-4 py-1.5 md:sticky md:top-0 md:z-20">
    <div className="min-w-0">
      <h1 className="truncate text-[1.3rem] leading-tight">{title}</h1>
      {description && <p className="truncate text-sm leading-tight text-muted">{description}</p>}
    </div>
    {actions && <div className={`${hideActionsOnMobile ? 'hidden md:flex' : 'flex'} shrink-0 items-center gap-2`}>{actions}</div>}
  </header>
);
