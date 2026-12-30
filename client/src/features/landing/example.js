// The example on the landing page and in the intro. It is always labelled as
// an example, carries no vote counts or names, and both sources are real:
//   Muchnik, Aral & Taylor, "Social Influence Bias", Science 341 (2013)
//   Instagram's announcement of optional like counts (2021)
export const EXAMPLE = {
  question: 'Should social media hide public like counts?',
  options: [
    { _id: 'for', label: 'For' },
    { _id: 'against', label: 'Against' },
  ],
  arguments: {
    for: {
      content: 'People judge a post by its number before they read it. In an experiment on a news site, one fake upvote raised a comment’s final score by 25% on average.',
      references: [{ url: 'https://doi.org/10.1126/science.1240466' }],
    },
    against: {
      content: 'Instagram tried it. Not seeing like counts was “beneficial for some, and annoying to others”, so people got the choice. That’s better than hiding them for everyone.',
      references: [{ url: 'https://about.instagram.com/blog/announcements/giving-people-more-control' }],
    },
  },
  unsourced: 'Everybody knows like counts are bad for teenagers.',
  proofRequest: 'Needs proof: Where does this claim come from?',
  challenge: '> People judge a post by its number before they read it.\n\nThen the ranking is the problem. Hide the number and the same posts still come first.',
};
