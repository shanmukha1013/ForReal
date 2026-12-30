import { useCallback, useEffect, useLayoutEffect, useRef } from 'react';

const ACTIVE = '[aria-current="page"], [aria-selected="true"], [aria-pressed="true"]';

// Slides one shared indicator to whichever child is active. The indicator is
// written to directly, so moving it never re-renders the list.
//
// Attach containerRef to a position:relative parent, and indicatorRef to an
// aria-hidden element with the .glide class inside it.
export const useGlide = (activeKey) => {
  const containerRef = useRef(null);
  const indicatorRef = useRef(null);
  const placedRef = useRef(false);

  const place = useCallback((animate) => {
    const container = containerRef.current;
    const indicator = indicatorRef.current;
    if (!container || !indicator) return;

    const active = container.querySelector(ACTIVE);
    // Nothing active, or the container is hidden at this breakpoint.
    if (!active || !active.offsetWidth) {
      indicator.style.opacity = '0';
      placedRef.current = false;
      return;
    }

    const slide = animate && placedRef.current;
    if (!slide) indicator.style.transition = 'none';
    indicator.style.width = `${active.offsetWidth}px`;
    indicator.style.height = `${active.offsetHeight}px`;
    indicator.style.transform = `translate(${active.offsetLeft}px, ${active.offsetTop}px)`;
    indicator.style.opacity = '1';
    if (!slide) {
      void indicator.offsetWidth; // commit the jump before restoring transitions
      indicator.style.transition = '';
    }
    placedRef.current = true;

    // Keep the active tab visible in a strip that scrolls sideways.
    if (container.scrollWidth > container.clientWidth) {
      container.scrollTo({
        left: active.offsetLeft - (container.clientWidth - active.offsetWidth) / 2,
        behavior: slide ? 'smooth' : 'auto',
      });
    }
  }, []);

  useLayoutEffect(() => {
    place(true);
  }, [activeKey, place]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return undefined;
    let first = true;
    const observer = new ResizeObserver(() => {
      if (first) {
        first = false;
        return;
      }
      place(false);
    });
    observer.observe(container);
    // Labels change width when the web font arrives.
    document.fonts?.ready.then(() => place(false));
    return () => observer.disconnect();
  }, [place]);

  return { containerRef, indicatorRef };
};
