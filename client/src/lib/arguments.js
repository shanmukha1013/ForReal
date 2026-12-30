// "Challenge this" and "Needs proof" are ordinary replies with a readable
// prefix, so they need nothing new from the API and still make sense as plain
// text anywhere else the reply is shown.
const QUOTE_PREFIX = '> ';
const PROOF_PREFIX = 'Needs proof: ';

const MAX_QUOTE = 280;

export const parseArgument = (content = '') => {
  if (content.startsWith(QUOTE_PREFIX)) {
    const [quote, ...rest] = content.split('\n\n');
    return { kind: 'challenge', quote: quote.slice(QUOTE_PREFIX.length), body: rest.join('\n\n') };
  }
  if (content.startsWith(PROOF_PREFIX)) {
    return { kind: 'proof', quote: null, body: content.slice(PROOF_PREFIX.length) };
  }
  return { kind: 'plain', quote: null, body: content };
};

// The passage a challenge answers: the last paragraph of the original, on one line.
export const quoteFrom = (content = '') => {
  const passage = content.split('\n\n').pop().replace(/\s+/g, ' ').trim();
  return passage.length > MAX_QUOTE ? `${passage.slice(0, MAX_QUOTE - 1).trimEnd()}…` : passage;
};

export const composeReply = ({ kind, quote, text }) => {
  if (kind === 'challenge') return `${QUOTE_PREFIX}${quote}\n\n${text}`;
  if (kind === 'proof') return `${PROOF_PREFIX}${text}`;
  return text;
};

const endorsements = (argument) => argument.reactionsCount?.like || 0;

// The most endorsed argument on each side. Returns nothing for a side when the
// answer is not certain: no endorsements, a tie, or arguments not loaded yet.
export const strongestPerSide = (args, { sort, isComplete }) => {
  const ids = new Set();
  if (!isComplete && sort !== 'top') return ids;

  const lastLoaded = args.length ? endorsements(args[args.length - 1]) : 0;
  const bySide = new Map();
  args.forEach((argument) => {
    const key = String(argument.optionId || 'neutral');
    bySide.set(key, [...(bySide.get(key) || []), argument]);
  });

  bySide.forEach((group) => {
    const best = Math.max(...group.map(endorsements));
    const leaders = group.filter((argument) => endorsements(argument) === best);
    const mayTieLater = !isComplete && lastLoaded === best;
    if (best > 0 && leaders.length === 1 && !mayTieLater) ids.add(leaders[0]._id);
  });
  return ids;
};
