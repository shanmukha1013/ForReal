import React, { useCallback, useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { useLocation, useNavigate } from 'react-router-dom';
import { Search, X } from 'lucide-react';
import { searchScope, searchUrl } from '@/lib/searchScope';

const isTyping = (el) => el?.matches?.('input, textarea, select, [contenteditable="true"]');

/*
 * A search icon that opens into a field. The field is laid over `position:
 * relative` parent space and revealed with a clip that starts at the icon, so
 * nothing around it is pushed. "/" opens it, Escape closes it, and results
 * open on Explore, or in the Complaint Box when that is where it was opened.
 */
export const SearchExpand = ({ className = '', fieldClassName = '' }) => {
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState('');
  const buttonRef = useRef(null);
  const formRef = useRef(null);
  const inputRef = useRef(null);
  const navigate = useNavigate();
  const location = useLocation();
  const scope = searchScope(location.pathname);

  const open = useCallback(() => {
    const icon = buttonRef.current.getBoundingClientRect();
    const form = formRef.current;
    const box = form.getBoundingClientRect();
    form.style.setProperty('--clip-l', `${Math.max(0, icon.left - box.left)}px`);
    form.style.setProperty('--clip-r', `${Math.max(0, box.right - icon.right)}px`);
    void form.offsetWidth; // start the reveal from the icon's position
    // Rendered synchronously so the field can take focus inside the same tap,
    // which is what makes phones raise the keyboard.
    flushSync(() => setIsOpen(true));
    inputRef.current.focus({ preventScroll: true });
  }, []);

  const close = ({ refocus = false } = {}) => {
    setIsOpen(false);
    setQuery('');
    if (refocus) buttonRef.current?.focus({ preventScroll: true });
  };

  useEffect(() => {
    const onKey = (e) => {
      if (e.key !== '/' || e.metaKey || e.ctrlKey || e.altKey || isTyping(e.target)) return;
      if (!buttonRef.current?.offsetParent) return; // hidden at this breakpoint
      if (document.querySelector('[aria-modal="true"]')) return; // a dialog has the page
      e.preventDefault();
      open();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);

  const submit = (e) => {
    e.preventDefault();
    const q = query.trim();
    if (!q) return inputRef.current?.focus();
    close();
    return navigate(searchUrl(location, q));
  };

  return (
    <div className={className}>
      <button
        ref={buttonRef}
        type="button"
        className="icon-button"
        onClick={open}
        aria-label={scope.label}
        aria-expanded={isOpen}
        aria-keyshortcuts="/"
      >
        <Search size={20} aria-hidden="true" />
      </button>
      <form
        ref={formRef}
        role="search"
        onSubmit={submit}
        inert={!isOpen}
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget) && !query) close();
        }}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            e.stopPropagation();
            close({ refocus: true });
          }
        }}
        style={{ clipPath: isOpen ? 'inset(0 0 0 0 round 0.625rem)' : 'inset(0 var(--clip-r, 0px) 0 var(--clip-l, 0px) round 0.625rem)' }}
        className={`absolute z-10 flex items-center rounded-control border border-primary bg-background transition-[clip-path,opacity] duration-(--dur-glide) ease-glide ${
          isOpen ? 'opacity-100' : 'pointer-events-none opacity-0'
        } ${fieldClassName}`}
      >
        <Search size={20} className="ml-3 shrink-0 text-primary" aria-hidden="true" />
        <input
          ref={inputRef}
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={scope.placeholder}
          aria-label={scope.about}
          enterKeyHint="search"
          autoComplete="off"
          className="h-10 min-w-0 flex-1 bg-transparent px-2.5 text-base focus-visible:outline-none"
        />
        <button
          type="button"
          className="icon-button !h-9 !w-9 mr-0.5"
          onClick={() => (query ? (setQuery(''), inputRef.current?.focus()) : close({ refocus: true }))}
          aria-label={query ? 'Clear search' : 'Close search'}
        >
          <X size={18} aria-hidden="true" />
        </button>
      </form>
    </div>
  );
};
