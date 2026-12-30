// What each mark on an argument means. Shared by the sidebar key and the
// landing page so the two can never disagree.
export const MARKS = [
  { id: 'source', tone: 'ivory', label: 'Source added', text: 'The claim links to something you can open and read.' },
  { id: 'strongest', tone: 'ivory', label: 'Strongest argument', text: 'More people endorsed it than any other argument on its side.' },
  { id: 'proof', tone: 'terracotta', label: 'Needs proof', text: 'Somebody asked where the claim comes from.' },
  { id: 'challenge', tone: 'terracotta', label: 'Challenge this', text: 'Quote the argument and answer it directly.' },
  { id: 'changed', tone: 'sage', label: 'Changed my mind', text: 'Move your vote to another side while the debate is live.' },
];

export const HOUSE_RULES = [
  { rule: 'Challenge ideas.', detail: 'Question the claim, not the person making it.' },
  { rule: 'Defend your opinions.', detail: 'Give reasons, and sources when you have them.' },
  { rule: 'Respect the conversation.', detail: 'Disagree as hard as you like. Never make it personal.' },
];
