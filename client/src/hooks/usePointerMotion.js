import { useEffect, useRef } from 'react';

const canMove = () =>
  window.matchMedia('(hover: hover) and (pointer: fine)').matches
  && !window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// Draws a button a few pixels toward the cursor. The shift is capped well
// inside the button's own padding, so the target never escapes the pointer.
export const useMagnetic = ({ strength = 0.18, max = 6 } = {}) => {
  const ref = useRef(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || !canMove()) return undefined;
    const clamp = (n) => Math.max(-max, Math.min(max, n));
    el.style.transition = 'transform 0.28s var(--ease-out-soft)';

    const move = (e) => {
      const box = el.getBoundingClientRect();
      const x = clamp((e.clientX - box.left - box.width / 2) * strength);
      const y = clamp((e.clientY - box.top - box.height / 2) * strength);
      el.style.transform = `translate(${x}px, ${y}px)`;
    };
    const rest = () => {
      el.style.transform = '';
    };
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerleave', rest);
    return () => {
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerleave', rest);
    };
  }, [strength, max]);

  return ref;
};

// Leans a surface in the direction the pointer is travelling, in proportion
// to its speed, then settles flat as soon as the pointer slows down.
export const useVelocityTilt = ({ max = 2.5 } = {}) => {
  const ref = useRef(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || !canMove()) return undefined;
    const clamp = (n) => Math.max(-max, Math.min(max, n));
    let last = null;
    let frame = null;
    let rx = 0;
    let ry = 0;

    const tick = () => {
      rx *= 0.9;
      ry *= 0.9;
      const still = Math.abs(rx) < 0.02 && Math.abs(ry) < 0.02;
      el.style.transform = still ? '' : `perspective(900px) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg)`;
      frame = still ? null : requestAnimationFrame(tick);
    };
    const move = (e) => {
      if (last) {
        const dt = Math.max(8, e.timeStamp - last.t);
        ry = clamp(ry + ((e.clientX - last.x) / dt) * 0.5);
        rx = clamp(rx - ((e.clientY - last.y) / dt) * 0.5);
        frame ??= requestAnimationFrame(tick);
      }
      last = { x: e.clientX, y: e.clientY, t: e.timeStamp };
    };
    const leave = () => {
      last = null;
    };
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerleave', leave);
    return () => {
      cancelAnimationFrame(frame);
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerleave', leave);
    };
  }, [max]);

  return ref;
};
