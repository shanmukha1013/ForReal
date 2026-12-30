import React, { useCallback, useEffect, useLayoutEffect, useRef } from 'react';
import { createPortal } from 'react-dom';

const EDGE = 8;
const GAP = 6;

/*
 * A floating panel next to a rectangle on the page. It stays inside the
 * screen, moves again when its content changes size, closes on Escape or a
 * press outside, and hands focus back to where it came from.
 */
export const Popover = ({ anchor, align = 'start', onClose, children, label, role = 'menu', className = '' }) => {
  const panelRef = useRef(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const place = useCallback(() => {
    const panel = panelRef.current;
    if (!panel) return;
    const { offsetWidth: width, offsetHeight: height } = panel;
    const viewWidth = document.documentElement.clientWidth;
    const viewHeight = window.innerHeight;
    const wantedLeft = align === 'end' ? anchor.right - width : anchor.left;
    const below = anchor.bottom + GAP;
    const above = anchor.top - GAP - height;
    const top = below + height <= viewHeight - EDGE ? below : above >= EDGE ? above : Math.max(EDGE, viewHeight - height - EDGE);
    panel.style.left = `${Math.max(EDGE, Math.min(wantedLeft, viewWidth - width - EDGE))}px`;
    panel.style.top = `${top}px`;
  }, [anchor, align]);

  useLayoutEffect(() => {
    place();
    const observer = new ResizeObserver(place);
    observer.observe(panelRef.current);
    window.addEventListener('resize', place);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', place);
    };
  }, [place]);

  useEffect(() => {
    const returnTo = document.activeElement;
    const onPointerDown = (e) => {
      if (!panelRef.current?.contains(e.target)) onCloseRef.current();
    };
    const onKeyDown = (e) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      onCloseRef.current();
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown, true);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown, true);
      if (returnTo?.isConnected && (!document.activeElement || document.activeElement === document.body)) returnTo.focus({ preventScroll: true });
    };
  }, []);

  return createPortal(
    <div ref={panelRef} role={role} aria-label={label} tabIndex={-1} className={`menu-panel fixed left-0 top-0 z-[75] ${className}`}>
      {children}
    </div>,
    document.body
  );
};
