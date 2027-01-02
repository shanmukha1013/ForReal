import React, { forwardRef } from 'react';
import { Link } from 'react-router-dom';
import { RotateCcw } from 'lucide-react';
import { DrawnCheck } from './DrawnCheck';

const VARIANTS = {
  primary: 'border-primary bg-primary text-background hover:border-primary-hover hover:bg-primary-hover',
  secondary: 'border-line-strong bg-background text-primary hover:border-primary hover:bg-tint',
  ghost: 'border-transparent bg-transparent text-primary hover:bg-tint-strong',
  // For dark green surfaces.
  ivory: 'border-ivory bg-ivory text-primary hover:border-background hover:bg-background',
  'ghost-ivory': 'border-background/45 bg-transparent text-background hover:border-background hover:bg-background/10',
  // Changing your mind.
  sage: 'border-sage bg-sage text-text hover:bg-sage/80',
  terracotta: 'border-terracotta bg-terracotta text-background hover:border-terracotta-hover hover:bg-terracotta-hover',
  danger: 'border-text bg-background text-text hover:bg-text hover:text-background',
};

const SIZES = {
  sm: 'h-10 px-3.5 text-sm pointer-coarse:h-11',
  md: 'h-11 px-5 text-base',
  lg: 'h-13 px-6 text-base',
};

const base = 'relative inline-flex select-none items-center justify-center overflow-hidden whitespace-nowrap rounded-control border font-semibold transition-[background-color,border-color,color,transform,opacity] duration-(--dur-state) active:scale-[0.98] disabled:active:scale-100';

const buttonClasses = ({ variant, size, fullWidth, className }) =>
  `${base} ${VARIANTS[variant] || VARIANTS.primary} ${SIZES[size] || SIZES.md} ${fullWidth ? 'w-full' : ''} ${className}`;

const Face = ({ shown, children }) => (
  <span className="btn-face" data-shown={shown} aria-hidden={!shown}>{children}</span>
);

/*
 * One button, five states. Pass `state` from useSubmitState (idle, loading,
 * success, error) or just `isLoading`. Every label shares one grid cell, so
 * the button is always as wide as its longest label and never jumps.
 */
export const Button = forwardRef(({
  children,
  variant = 'primary',
  size = 'md',
  state,
  isLoading = false,
  loadingLabel,
  successLabel,
  errorLabel = 'Try again',
  disabled = false,
  fullWidth = false,
  className = '',
  type = 'button',
  to,
  ...props
}, ref) => {
  const classes = buttonClasses({ variant, size, fullWidth, className });

  if (to) {
    // A link has nothing to wait for: here `state` is for the page it opens.
    return (
      <Link ref={ref} to={to} state={state} className={classes} {...props}>
        <span className="inline-flex items-center gap-2">{children}</span>
      </Link>
    );
  }

  const current = state || (isLoading ? 'loading' : 'idle');
  const isBusy = current === 'loading';
  // Without a label of its own, a state keeps showing the resting label.
  const face = (current === 'success' && !successLabel) || (isBusy && !loadingLabel) ? 'idle' : current;

  return (
    <button
      ref={ref}
      type={type}
      // The success state is not dimmed, but it cannot be pressed again either.
      disabled={disabled && !isBusy && current !== 'success'}
      aria-disabled={isBusy || current === 'success' || undefined}
      aria-busy={isBusy || undefined}
      data-state={current}
      className={`${classes} disabled:!border-transparent disabled:!bg-tint-strong disabled:!text-muted aria-disabled:cursor-default`}
      {...props}
      onClick={(e) => {
        if (isBusy || current === 'success') {
          e.preventDefault();
          return;
        }
        props.onClick?.(e);
      }}
    >
      <span className="grid">
        <Face shown={face === 'idle'}>{children}</Face>
        {loadingLabel && <Face shown={face === 'loading'}>{loadingLabel}</Face>}
        {successLabel && (
          <Face shown={face === 'success'}>
            {face === 'success' && <DrawnCheck size={18} />}
            {successLabel}
          </Face>
        )}
        {state && (
          <Face shown={face === 'error'}>
            <RotateCcw size={16} aria-hidden="true" /> {errorLabel}
          </Face>
        )}
      </span>
      <span className="btn-progress" aria-hidden="true" />
      {current === 'success' && successLabel && <span className="sr-only" role="status">{successLabel}</span>}
    </button>
  );
});

Button.displayName = 'Button';
