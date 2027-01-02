// Complaints are public, so they are checked for details that would expose
// somebody: a mobile number, an email or home address, an ID or card number.
// This only recognises patterns. Names, accusations and threats need a person,
// which is what reports and moderators are for.
const PATTERNS = [
  // Mobile numbers. Helplines and landlines of public offices pass.
  ['a phone number', /(?<![\d-])(?:\+?91[\s-]?|0)?[6-9]\d{4}[\s-]?\d{5}(?![\d-])/],
  ['a phone number', /(?<![\d+])\+\d{1,3}[\s-]?\(?\d{2,4}\)?[\s-]?\d{3,4}[\s-]?\d{3,4}(?!\d)/],
  ['a phone number', /(?<!\d)\(?\d{3}\)?[\s.-]\d{3}[\s.-]\d{4}(?!\d)/],
  ['an email address', /[^\s@<>()]{1,64}@[^\s@<>()]{1,255}\.[a-z]{2,}/i],
  ['a card number', /(?<!\d)(?:\d{4}[\s-]){3}\d{4}(?!\d)/],
  ['an ID number', /(?<!\d)[2-9]\d{3}[\s-]\d{4}[\s-]\d{4}(?![\s-]?\d)/], // Aadhaar
  ['an ID number', /\b[A-Z]{3}[ABCFGHLJPT][A-Z]\d{4}[A-Z]\b/], // PAN
  ['a home address', /\b(?:house|home|flat|door|apartment|apt)\s*(?:no|number|num)\b\.?\s*[:#-]?\s*[a-z]?-?\d/i],
  ['a home address', /\bh\.?\s?no\.?\s*[:#-]?\s*\d/i],
];
// In a place name even "Flat 302" is a home.
const HOME_IN_PLACE = /\b(?:house|home|flat|door|apartment|apt|villa)\s*#?\s*[a-z]?-?\d/i;

const findPrivateDetail = (text, { isPlace = false } = {}) => {
  const hit = PATTERNS.find(([, pattern]) => pattern.test(text));
  if (hit) return hit[0];
  return isPlace && HOME_IN_PLACE.test(text) ? 'a home address' : null;
};

// Returns what has to be taken out, by field: [{ field, detail, message }]
const findPrivateDetails = (fields) => Object.entries(fields).flatMap(([field, text]) => {
  const detail = text && findPrivateDetail(text, { isPlace: ['area', 'city', 'state'].includes(field) });
  if (!detail) return [];
  return [{
    field,
    detail,
    message: `This looks like ${detail}. Complaints are public, so please take it out.`,
  }];
});

module.exports = { findPrivateDetails };
