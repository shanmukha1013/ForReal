import React, { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { usePresence } from '@/hooks/usePresence';

const FOCUSABLE = 'a[href], button:not([disabled]), textarea, input, select, [tabindex]:not([tabindex="-1"])';

export const Modal = ({ isOpen, onClose, title, description, children, footer, size = 'md', labelledBy }) => {
  const { isMounted, isClosing } = usePresence(isOpen, 180);
  const panelRef = useRef(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!isOpen) return undefined;
    const previouslyFocused = document.activeElement;
    const { overflow } = document.body.style;
    document.body.style.overflow = 'hidden';

    // Focus the first form control (or the safest button) when it opens.
    const panel = panelRef.current;
    const first = panel?.querySelector('[data-autofocus]')
      || panel?.querySelector('input, textarea, select')
      || panel?.querySelector(FOCUSABLE);
    (first || panel)?.focus({ preventScroll: true });

    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onCloseRef.current?.();
      }
      if (e.key === 'Tab' && panel) {
        const nodes = [...panel.querySelectorAll(FOCUSABLE)];
        if (!nodes.length) return;
        const firstNode = nodes[0];
        const lastNode = nodes[nodes.length - 1];
        if (e.shiftKey && document.activeElement === firstNode) {
          e.preventDefault();
          lastNode.focus();
        } else if (!e.shiftKey && document.activeElement === lastNode) {
          e.preventDefault();
          firstNode.focus();
        }
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = overflow;
      previouslyFocused?.focus?.({ preventScroll: true });
    };
  }, [isOpen]);

  if (!isMounted) return null;

  const width = size === 'sm' ? 'max-w-md' : size === 'lg' ? 'max-w-2xl' : 'max-w-xl';

  return createPortal(
    <div
      className={`fixed inset-0 z-[80] flex items-end justify-center transition-opacity duration-150 sm:items-center sm:p-6 ${isClosing ? 'pointer-events-none opacity-0' : ''}`}
      inert={isClosing}
    >
      <div className="absolute inset-0 bg-text/45 animate-fade" onClick={onClose} aria-hidden="true" />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelledBy || 'modal-title'}
        tabIndex={-1}
        className={`relative flex max-h-[92dvh] w-full ${width} animate-sheet flex-col overflow-hidden rounded-t-card bg-background shadow-float sm:rounded-card`}
      >
        <div className="flex items-start justify-between gap-4 px-5 pb-2 pt-5 sm:px-6 sm:pt-6">
          <div className="min-w-0">
            <h2 id={labelledBy || 'modal-title'} className="text-2xl">{title}</h2>
            {description && <p className="mt-1 text-[0.9375rem] text-muted">{description}</p>}
          </div>
          <button type="button" onClick={onClose} className="icon-button -mr-2 -mt-1.5" aria-label="Close dialog">
            <X size={20} strokeWidth={2.25} />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-5 py-3 sm:px-6">{children}</div>
        {footer && (
          <div className="flex justify-end gap-2 px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-4 sm:px-6 sm:pb-6">
            {footer}
          </div>
        )}
      </div>
    </div>,
    document.body
  );
};
