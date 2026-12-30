import { displayName, sameId } from '@/lib/format';

const DAY_MS = 24 * 60 * 60 * 1000;
const startOfDay = (date) => new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
const daysAgo = (value) => Math.round((startOfDay(new Date()) - startOfDay(new Date(value))) / DAY_MS);

export const clock = (value) => new Date(value).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

const longDate = (value) => {
  const date = new Date(value);
  const sameYear = date.getFullYear() === new Date().getFullYear();
  return date.toLocaleDateString([], { day: 'numeric', month: 'long', ...(sameYear ? {} : { year: 'numeric' }) });
};

export const dayKey = (value) => startOfDay(new Date(value));

// Today, Yesterday, a weekday within the last week, then a date.
export const dayLabel = (value) => {
  const days = daysAgo(value);
  if (days <= 0) return 'Today';
  if (days === 1) return 'Yesterday';
  if (days < 7) return new Date(value).toLocaleDateString([], { weekday: 'long' });
  return longDate(value);
};

// The chat list: a time today, then as short as possible.
export const listTime = (value) => {
  const days = daysAgo(value);
  if (days <= 0) return clock(value);
  if (days === 1) return 'Yesterday';
  if (days < 7) return new Date(value).toLocaleDateString([], { weekday: 'short' });
  return new Date(value).toLocaleDateString([], { day: '2-digit', month: '2-digit', year: '2-digit' });
};

export const lastSeenText = (value) => {
  if (!value) return '';
  const days = daysAgo(value);
  if (days <= 0) return `last seen today at ${clock(value)}`;
  if (days === 1) return `last seen yesterday at ${clock(value)}`;
  return `last seen ${longDate(value)}`;
};

export const fullTime = (value) => `${dayLabel(value)} at ${clock(value)}`;

export const duration = (seconds = 0) => {
  const total = Math.max(0, Math.round(seconds));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
};

export const fileSize = (bytes = 0) => {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
};

export const fileKind = (name = '') => (name.includes('.') ? name.split('.').pop().slice(0, 5).toUpperCase() : 'FILE');

export const otherPerson = (conversation, userId) =>
  conversation?.participants?.find((p) => !sameId(p._id, userId)) || conversation?.participants?.[0];

export const senderId = (message) => String(message?.sender?._id || message?.sender || '');

// One line that stands for a message in the list, in a quote or in a toast.
// `kind` says which small icon goes in front of it.
export const summarize = (message, userId) => {
  if (!message) return { kind: null, text: '' };
  if (message.isDeleted) {
    return { kind: 'deleted', text: sameId(senderId(message), userId) ? 'You deleted this message' : 'This message was deleted' };
  }
  const { type, content, media } = message;
  if (type === 'image') return { kind: 'image', text: content || 'Photo' };
  if (type === 'gif') return { kind: 'image', text: content || 'GIF' };
  if (type === 'voice') return { kind: 'voice', text: media?.duration ? `Voice message (${duration(media.duration)})` : 'Voice message' };
  if (type === 'document') return { kind: 'document', text: content || media?.name || 'Document' };
  return { kind: null, text: content || '' };
};

// Without the marks for bold, italics, strikes and code, on one line.
export const plainText = (content = '') => content
  .replace(/```([\s\S]+?)```/g, '$1')
  .replace(/`([^`\n]+)`/g, '$1')
  .replace(/(?<![\p{L}\p{N}*_~/])([*_~])(?!\s)([^*_~\n]+?)(?<!\s)\1(?![\p{L}\p{N}*_~])/gu, '$2')
  .replace(/\s+/g, ' ')
  .trim();

export const nameOf = (person, userId) => (sameId(person?._id || person, userId) ? 'You' : displayName(person));

const segmenter = typeof Intl !== 'undefined' && Intl.Segmenter ? new Intl.Segmenter(undefined, { granularity: 'grapheme' }) : null;
const EMOJI_ONLY = /^(?:\p{Extended_Pictographic}|\p{Regional_Indicator}|\p{Emoji_Component}|\u200D|\uFE0F|\u20E3|\s)+$/u;

// How many emoji a message consists of, or 0 when it has any other text.
// One to three of them are drawn large.
export const emojiCount = (content = '') => {
  const text = content.trim();
  if (!text || text.length > 60 || !EMOJI_ONLY.test(text) || !/\p{Extended_Pictographic}|\p{Regional_Indicator}|\u20E3/u.test(text)) return 0;
  const compact = text.replace(/\s+/g, '');
  return segmenter ? [...segmenter.segment(compact)].length : 4;
};
