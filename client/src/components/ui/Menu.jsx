import React, { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { Check } from 'lucide-react';
import { usePresence } from '@/hooks/usePresence';

const GAP = 6;
const EDGE = 8;

/*
 * A menu that opens out of the control that was pressed. It is measured
 * against the viewport every time it opens: it flips above the trigger when
 * there is no room below, is clamped to the screen edges, and scales from the
 * exact point where the trigger sits.
 *
 * items: { label, icon, to | onSelect, checked }
 */
export const Menu = ({ items, label, children, align = 'end', triggerClassName = 'icon-button', matchWidth = false }) => {
  const [isOpen, setIsOpen] = useState(false);
  const { isMounted, isClosing } = usePresence(isOpen, 120);
  const triggerRef = useRef(null);
  const panelRef = useRef(null);
  const id = useId();

  const position = useCallback(() => {
    const trigger = triggerRef.current;
    const panel = panelRef.current;
    if (!trigger || !panel) return;
    const box = trigger.getBoundingClientRect();
    if (matchWidth) panel.style.minWidth = `${box.width}px`;
    const { offsetWidth: width, offsetHeight: height } = panel;
    const viewWidth = document.documentElement.clientWidth;
    const viewHeight = window.innerHeight;

    const fitsBelow = box.bottom + GAP + height <= viewHeight - EDGE;
    const fitsAbove = box.top - GAP - height >= EDGE;
    const below = fitsBelow || !fitsAbove;
    const wantedLeft = align === 'end' ? box.right - width : box.left;
    const left = Math.max(EDGE, Math.min(wantedLeft, viewWidth - width - EDGE));

    panel.style.left = `${left}px`;
    panel.style.top = below ? `${box.bottom + GAP}px` : `${box.top - GAP - height}px`;
    panel.style.maxHeight = `${below ? viewHeight - box.bottom - GAP - EDGE : box.top - GAP - EDGE}px`;
    panel.style.transformOrigin = `${box.left + box.width / 2 - left}px ${below ? '0%' : '100%'}`;
  }, [align, matchWidth]);

  useLayoutEffect(() => {
    if (!isOpen) return undefined;
    position();
    const entries = panelRef.current?.querySelectorAll('[role^="menuitem"]');
    ([...(entries || [])].find((el) => el.getAttribute('aria-checked') === 'true') || entries?.[0])?.focus({ preventScroll: true });
    window.addEventListener('resize', position);
    window.addEventListener('scroll', position, true);
    return () => {
      window.removeEventListener('resize', position);
      window.removeEventListener('scroll', position, true);
    };
  }, [isOpen, position]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const onPointerDown = (e) => {
      if (panelRef.current?.contains(e.target) || triggerRef.current?.contains(e.target)) return;
      setIsOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [isOpen]);

  const close = () => {
    triggerRef.current?.focus({ preventScroll: true });
    setIsOpen(false);
  };

  const onKeyDown = (e) => {
    const entries = [...panelRef.current.querySelectorAll('[role^="menuitem"]')];
    const index = entries.indexOf(document.activeElement);
    const next = {
      ArrowDown: (index + 1) % entries.length,
      ArrowUp: (index - 1 + entries.length) % entries.length,
      Home: 0,
      End: entries.length - 1,
    }[e.key];
    if (next !== undefined) {
      e.preventDefault();
      entries[next].focus();
    } else if (e.key === 'Escape') {
      e.stopPropagation();
      close();
    } else if (e.key === 'Tab') {
      close();
    }
  };

  const itemClass = 'flex min-h-10 w-full items-center gap-2.5 rounded-[0.45rem] px-3 text-left text-[0.9375rem] font-medium text-text transition-colors hover:bg-tint-strong focus-visible:bg-tint-strong focus-visible:-outline-offset-2 pointer-coarse:min-h-11';

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        className={triggerClassName}
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={isOpen}
        aria-controls={isOpen ? id : undefined}
        onClick={() => setIsOpen((open) => !open)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault();
            setIsOpen(true);
          }
        }}
      >
        {children}
      </button>
      {isMounted && createPortal(
        <div
          ref={panelRef}
          id={id}
          role="menu"
          tabIndex={-1}
          aria-label={label}
          data-closing={isClosing}
          onKeyDown={onKeyDown}
          className="menu-panel fixed z-[70] min-w-44 overflow-y-auto rounded-[0.8rem] border border-line bg-background p-1 shadow-float"
        >
          {items.map(({ label: text, icon: Icon, to, onSelect, checked }) => {
            const content = (
              <>
                {Icon && <Icon size={17} strokeWidth={2} className="shrink-0 text-primary" aria-hidden="true" />}
                <span className="flex-1 truncate">{text}</span>
                {checked && <Check size={16} strokeWidth={2.5} className="shrink-0 text-primary" aria-hidden="true" />}
              </>
            );
            if (to) {
              return (
                <Link key={text} role="menuitem" tabIndex={-1} to={to} className={itemClass} onClick={() => setIsOpen(false)}>
                  {content}
                </Link>
              );
            }
            return (
              <button
                key={text}
                type="button"
                role={checked === undefined ? 'menuitem' : 'menuitemradio'}
                aria-checked={checked}
                tabIndex={-1}
                className={itemClass}
                onClick={() => {
                  close();
                  onSelect();
                }}
              >
                {content}
              </button>
            );
          })}
        </div>,
        document.body
      )}
    </>
  );
};
