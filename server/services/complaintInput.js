const Complaint = require('../models/Complaint');
const ComplaintComment = require('../models/ComplaintComment');
const { CATEGORIES, LIMITS } = require('../config/complaintOptions');
const { httpError, isObjectId, asString, asTrimmed, normalizeReferenceUrl } = require('../utils/validators');
const { findPrivateDetails } = require('../utils/privateDetails');

// Reads what people send to the Complaint Box and refuses what can't be
// published, with a sentence they can act on.

const isOn = (value) => value === true || value === 'true'; // forms with files send text
const oneLine = (value) => asTrimmed(value).replace(/\s+/g, ' ');

const readDraft = (body = {}) => ({
  title: oneLine(body.title),
  description: asTrimmed(body.description),
  category: asString(body.category),
  location: { area: oneLine(body.area), city: oneLine(body.city), state: oneLine(body.state) },
});

// [{ field, message }], empty when the draft can be published.
const findProblems = ({ title, description, category, location }) => {
  const problems = [];
  const checkLength = (field, text, { min, max }, name) => {
    if (text.length < min) problems.push({ field, message: `${name} needs at least ${min} characters.` });
    else if (text.length > max) problems.push({ field, message: `${name} can have up to ${max} characters.` });
  };
  checkLength('title', title, LIMITS.title, 'The title');
  if (!Object.hasOwn(CATEGORIES, category)) problems.push({ field: 'category', message: 'Choose a category.' });
  checkLength('description', description, LIMITS.description, 'The description');
  Object.entries(location).forEach(([field, text]) => {
    if (text.length > LIMITS.place) problems.push({ field, message: `Use up to ${LIMITS.place} characters here.` });
  });
  return [...problems, ...findPrivateDetails({ title, description, ...location }).map(({ field, message }) => ({ field, message }))];
};

const readDraftOrThrow = (body) => {
  const draft = readDraft(body);
  const [problem] = findProblems(draft);
  if (problem) throw httpError(400, problem.message);
  return draft;
};

const refusePrivateDetails = (text) => {
  const [problem] = findPrivateDetails({ text });
  if (problem) throw httpError(400, problem.message);
  return text;
};

// Explanations, updates and reasons: all of them are shown to the public.
const readNote = (value, name) => {
  const text = asTrimmed(value);
  if (text.length < LIMITS.note.min) throw httpError(400, `${name} needs at least ${LIMITS.note.min} characters.`);
  if (text.length > LIMITS.note.max) throw httpError(400, `${name} can have up to ${LIMITS.note.max} characters.`);
  return refusePrivateDetails(text);
};

const readComment = (value) => {
  const text = asTrimmed(value);
  if (!text) throw httpError(400, 'A comment cannot be empty.');
  if (text.length > LIMITS.comment) throw httpError(400, `Comments are limited to ${LIMITS.comment} characters.`);
  return refusePrivateDetails(text);
};

const readLink = (value) => {
  if (!asTrimmed(value)) return null;
  const url = normalizeReferenceUrl(value);
  if (!url) throw httpError(400, 'That link doesn’t look right. Paste the full address, starting with https://.');
  return url;
};

const findComplaint = async (id, { withRemoved = false } = {}) => {
  const complaint = isObjectId(String(id)) && await Complaint.findById(id).lean();
  if (!complaint || (complaint.removedAt && !withRemoved)) throw httpError(404, 'This complaint is no longer here.');
  return complaint;
};

const findComment = async (complaint, commentId) => {
  const comment = isObjectId(commentId) && await ComplaintComment.findOne({ _id: commentId, complaint: complaint._id }).lean();
  if (!comment || comment.state !== 'visible') throw httpError(404, 'That comment is no longer here.');
  return comment;
};

module.exports = { isOn, oneLine, readDraft, readDraftOrThrow, findProblems, readNote, readComment, readLink, findComplaint, findComment };
