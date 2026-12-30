import React from 'react';

/*
 * *bold*, _italic_, ~struck~, `code`, ```blocks``` and links, the way people
 * already type them. Everything is built from React nodes, never from HTML.
 */
const LINK = /\b((?:https?:\/\/|www\.)[^\s<>"']+[^\s<>"'.,;:!?)\]}])/gi;
const EMOJI = /((?:\p{Extended_Pictographic}|\p{Regional_Indicator})(?:\p{Emoji_Modifier}|\u200D|\uFE0F|\u20E3|\p{Extended_Pictographic}|\p{Regional_Indicator}|[\u{E0020}-\u{E007F}])*)/gu;

const STYLES = [
  { pattern: /```([\s\S]+?)```/, tag: ({ children }) => <code className="my-1 block whitespace-pre-wrap rounded-chip bg-text/8 px-2 py-1.5 font-mono text-[0.9em]">{children}</code>, raw: true },
  { pattern: /`([^`\n]+)`/, tag: ({ children }) => <code className="rounded-chip bg-text/8 px-1 py-0.5 font-mono text-[0.9em]">{children}</code>, raw: true },
  { pattern: /(?<![\p{L}\p{N}*])\*(?!\s)([^*\n]+?)(?<!\s)\*(?![\p{L}\p{N}*])/u, tag: 'strong' },
  { pattern: /(?<![\p{L}\p{N}_])_(?!\s)([^_\n]+?)(?<!\s)_(?![\p{L}\p{N}_])/u, tag: 'em' },
  { pattern: /(?<![\p{L}\p{N}~])~(?!\s)([^~\n]+?)(?<!\s)~(?![\p{L}\p{N}~])/u, tag: 's' },
];

const withEmoji = (text, key) => text.split(EMOJI).map((part, i) =>
  (i % 2 ? <span key={`${key}-${i}`} className="emoji text-[1.2em]">{part}</span> : part));

const withLinks = (text, key) => text.split(LINK).flatMap((part, i) => {
  if (i % 2 === 0) return withEmoji(part, `${key}-${i}`);
  const href = part.startsWith('www.') ? `https://${part}` : part;
  return [(
    <a key={`${key}-${i}`} href={href} target="_blank" rel="noopener noreferrer nofollow" className="font-medium text-primary underline underline-offset-2 [overflow-wrap:anywhere]">
      {part}
    </a>
  )];
});

const format = (text, key = 'm') => {
  // Links go first: underscores inside an address are not italics.
  const parts = text.split(LINK);
  if (parts.length > 1) return parts.flatMap((part, i) => (i % 2 ? withLinks(part, `${key}l${i}`) : formatPlain(part, `${key}p${i}`)));
  return formatPlain(text, key);
};

const formatPlain = (text, key) => {
  let first = null;
  STYLES.forEach((style) => {
    const match = style.pattern.exec(text);
    if (match && (!first || match.index < first.match.index)) first = { style, match };
  });
  if (!first) return withEmoji(text, key);
  const { style: { tag: Tag, raw }, match } = first;
  return [
    ...withEmoji(text.slice(0, match.index), `${key}a`),
    <Tag key={`${key}b`}>{raw ? match[1] : format(match[1], `${key}b`)}</Tag>,
    ...formatPlain(text.slice(match.index + match[0].length), `${key}c`),
  ];
};

export const MessageText = React.memo(({ children = '' }) => <>{format(children)}</>);
MessageText.displayName = 'MessageText';
