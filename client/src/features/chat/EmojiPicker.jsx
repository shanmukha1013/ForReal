import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Apple, Clock, Flag, Hash, Lightbulb, PawPrint, Plane, Search, Smile, Trophy, User } from 'lucide-react';
import { EMOJI_GROUPS } from './emojiData';

const RECENT_KEY = 'forreal:recent-emoji';
const ICONS = { recent: Clock, smileys: Smile, people: User, nature: PawPrint, food: Apple, travel: Plane, activities: Trophy, objects: Lightbulb, symbols: Hash, flags: Flag };
const STARTERS = ['😂', '❤️', '👍', '🙏', '🔥', '😭', '😮', '🤔', '👏', '💯', '😅', '🎉', '😎', '🤝', '👀', '⚖️'];

const readRecent = () => {
  try {
    const list = JSON.parse(window.localStorage.getItem(RECENT_KEY));
    return Array.isArray(list) && list.length ? list : STARTERS;
  } catch {
    return STARTERS;
  }
};

export const rememberEmoji = (emoji) => {
  try {
    window.localStorage.setItem(RECENT_KEY, JSON.stringify([emoji, ...readRecent().filter((e) => e !== emoji)].slice(0, 27)));
  } catch {
    // Recents are a convenience.
  }
};

// Windows has no country flags and prints two letters instead. A real flag is
// one glyph, about as wide as any other emoji.
let flagsSupported = null;
const supportsFlags = () => {
  if (flagsSupported !== null) return flagsSupported;
  const context = document.createElement('canvas').getContext('2d');
  context.font = '32px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';
  flagsSupported = context.measureText('🇮🇳').width < context.measureText('😀').width * 1.25;
  return flagsSupported;
};

const split = (entry) => {
  const space = entry.indexOf(' ');
  return { emoji: entry.slice(0, space), name: entry.slice(space + 1) };
};

// Popular ones first, then whole words, then parts of words: "fire" finds the
// flame, then the engine, then the firefighter.
const search = (items, words) => {
  const rank = ({ emoji, name }) => {
    const parts = name.split(' ');
    if (!words.every((w) => parts.includes(w))) return 200 + parts.length;
    return STARTERS.includes(emoji) ? 0 : parts.length + (parts[0] === words[0] ? 0 : 100);
  };
  return items.filter((i) => words.every((w) => i.name.includes(w))).sort((a, b) => rank(a) - rank(b)).slice(0, 120);
};

const Grid = ({ items }) => (
  <div className="grid grid-cols-[repeat(auto-fill,minmax(2.6rem,1fr))]">
    {items.map(({ emoji, name }) => (
      <button
        key={emoji}
        type="button"
        data-emoji={emoji}
        title={name || undefined}
        aria-label={name || emoji}
        className="emoji flex h-11 items-center justify-center rounded-control text-[1.6rem] hover:bg-tint-strong focus-visible:bg-tint-strong focus-visible:-outline-offset-2"
      >
        {emoji}
      </button>
    ))}
  </div>
);

export default function EmojiPicker({ onPick, autoFocus = true, className = '' }) {
  const [query, setQuery] = useState('');
  const [active, setActive] = useState('recent');
  // The first two groups are drawn at once, the rest a moment later.
  const [isFull, setIsFull] = useState(false);
  const [recent] = useState(readRecent);
  const scrollRef = useRef(null);
  const searchRef = useRef(null);

  useEffect(() => {
    if (autoFocus && window.matchMedia('(hover: hover)').matches) searchRef.current?.focus({ preventScroll: true });
    const timer = setTimeout(() => setIsFull(true), 60);
    return () => clearTimeout(timer);
  }, [autoFocus]);

  const groups = useMemo(() => {
    const withFlags = supportsFlags();
    const all = EMOJI_GROUPS.map((g) => ({
      ...g,
      items: g.items.map(split).filter((item) => withFlags || !/\p{Regional_Indicator}/u.test(item.emoji)),
    }));
    const names = new Map(all.flatMap((g) => g.items.map((i) => [i.emoji, i.name])));
    return [{ id: 'recent', label: 'Recently used', items: recent.map((emoji) => ({ emoji, name: names.get(emoji) || '' })) }, ...all];
  }, [recent]);

  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const results = words.length ? search(groups.slice(1).flatMap((g) => g.items), words) : null;

  const jumpTo = (id) => {
    setQuery('');
    setIsFull(true);
    setActive(id);
    requestAnimationFrame(() => {
      const section = scrollRef.current?.querySelector(`[data-group="${id}"]`);
      if (section) scrollRef.current.scrollTop = section.offsetTop;
    });
  };

  const onScroll = () => {
    if (results) return;
    const top = scrollRef.current.scrollTop + 24;
    const sections = [...scrollRef.current.querySelectorAll('[data-group]')];
    const shown = sections.filter((s) => s.offsetTop <= top).pop();
    if (shown && shown.dataset.group !== active) setActive(shown.dataset.group);
  };

  return (
    <div
      className={`flex h-[23rem] max-h-[60dvh] flex-col overflow-hidden rounded-card border border-line bg-background shadow-float ${className}`}
      onClick={(e) => {
        const { emoji } = e.target.closest('[data-emoji]')?.dataset || {};
        if (!emoji) return;
        rememberEmoji(emoji);
        onPick(emoji);
      }}
      role="dialog"
      aria-label="Emoji"
    >
      <div className="flex border-b border-line px-1.5 pt-1" role="group" aria-label="Emoji categories">
        {groups.map(({ id, label }) => {
          const Icon = ICONS[id];
          const isActive = !results && active === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => jumpTo(id)}
              aria-label={label}
              aria-pressed={isActive}
              title={label}
              className={`flex h-10 flex-1 items-center justify-center border-b-[3px] transition-colors ${isActive ? 'border-primary text-primary' : 'border-transparent text-muted hover:text-primary'}`}
            >
              <Icon size={18} strokeWidth={2.1} aria-hidden="true" />
            </button>
          );
        })}
      </div>
      <label className="relative mx-3 mb-1 mt-3 block">
        <span className="sr-only">Search emoji</span>
        <Search size={17} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" aria-hidden="true" />
        <input
          ref={searchRef}
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== 'Enter' || !results?.length) return;
            e.preventDefault();
            rememberEmoji(results[0].emoji);
            onPick(results[0].emoji);
          }}
          placeholder="Search emoji"
          autoComplete="off"
          className="h-10 w-full rounded-control bg-tint-strong pl-10 pr-3 text-base focus-visible:outline-offset-0"
        />
      </label>
      <div ref={scrollRef} onScroll={onScroll} className="relative flex-1 overflow-y-auto overscroll-contain px-2 pb-2">
        {results ? (
          results.length ? <Grid items={results} /> : <p className="px-3 py-10 text-center text-muted">No emoji called “{query.trim()}”.</p>
        ) : (
          groups.slice(0, isFull ? undefined : 2).map(({ id, label, items }) => (
            <section key={id} data-group={id} aria-label={label}>
              <h2 className="px-1.5 pb-1 pt-3 text-sm font-semibold tracking-normal text-muted">{label}</h2>
              <Grid items={items} />
            </section>
          ))
        )}
      </div>
    </div>
  );
}
