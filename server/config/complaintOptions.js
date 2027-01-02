// The rules of the Complaint Box. Keep ids in sync with client/src/lib/complaints.js.
const CATEGORIES = {
  police: 'Police & Law Enforcement',
  government: 'Government & Public Services',
  community: 'Society & Community',
  infrastructure: 'Infrastructure',
  behaviour: 'Public Behaviour & Social Issues',
  education: 'Education',
  healthcare: 'Healthcare',
  environment: 'Environment',
  other: 'Other',
};

const STATUSES = ['OPEN', 'UNDER_REVIEW', 'ACTION_REPORTED', 'RESOLVED', 'CLOSED'];

// Who may move a complaint where. Only a reviewer can acknowledge, resolve or
// reject one. Its author can say that something was done, say that it did not
// help, or withdraw. Nobody else can change a status.
const TRANSITIONS = {
  reviewer: {
    OPEN: ['UNDER_REVIEW', 'ACTION_REPORTED', 'RESOLVED', 'CLOSED'],
    UNDER_REVIEW: ['ACTION_REPORTED', 'RESOLVED', 'CLOSED', 'OPEN'],
    ACTION_REPORTED: ['RESOLVED', 'UNDER_REVIEW', 'CLOSED', 'OPEN'],
    RESOLVED: ['UNDER_REVIEW', 'OPEN'],
    CLOSED: ['OPEN'],
  },
  author: {
    OPEN: ['ACTION_REPORTED', 'CLOSED'],
    UNDER_REVIEW: ['ACTION_REPORTED', 'CLOSED'],
    ACTION_REPORTED: ['OPEN', 'CLOSED'],
    RESOLVED: [],
    CLOSED: [],
  },
};

// Why a complaint was closed. An author can only withdraw.
const CLOSE_REASONS = ['withdrawn', 'rejected', 'concluded', 'duplicate'];

const REPORT_REASONS = ['private', 'misleading', 'harassment', 'violence', 'impersonation', 'spam', 'other'];

const LIMITS = {
  title: { min: 10, max: 120 },
  description: { min: 40, max: 4000 },
  place: 60,
  comment: 1000,
  note: { min: 10, max: 1000 },
  files: 4,
  fileMb: 5,
};

module.exports = { CATEGORIES, STATUSES, TRANSITIONS, CLOSE_REASONS, REPORT_REASONS, LIMITS };
