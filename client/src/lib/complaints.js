import {
  Archive, CircleCheck, CircleDot, Construction, Ellipsis, GraduationCap, Hammer, Handshake, HeartPulse, Landmark, Leaf, ScanEye, Shield, Users,
} from 'lucide-react';

// The Complaint Box in words. Ids and limits are in sync with
// server/config/complaintOptions.js.

export const COMPLAINT_CATEGORIES = [
  { id: 'police', label: 'Police & Law Enforcement', icon: Shield },
  { id: 'government', label: 'Government & Public Services', icon: Landmark },
  { id: 'community', label: 'Society & Community', icon: Users },
  { id: 'infrastructure', label: 'Infrastructure', icon: Construction },
  { id: 'behaviour', label: 'Public Behaviour & Social Issues', icon: Handshake },
  { id: 'education', label: 'Education', icon: GraduationCap },
  { id: 'healthcare', label: 'Healthcare', icon: HeartPulse },
  { id: 'environment', label: 'Environment', icon: Leaf },
  { id: 'other', label: 'Other', icon: Ellipsis },
];

export const categoryOf = (id) => COMPLAINT_CATEGORIES.find((c) => c.id === id) || COMPLAINT_CATEGORIES.at(-1);

// From an open outline to solid green: the fuller the badge, the further the
// complaint has come. Each has an icon, so colour is never the only sign.
export const COMPLAINT_STATUS = {
  OPEN: { label: 'Open', icon: CircleDot, tone: 'border-primary bg-background text-primary', meaning: 'Published and waiting for somebody to take it up.' },
  UNDER_REVIEW: { label: 'Under review', icon: ScanEye, tone: 'border-ivory bg-ivory text-primary', meaning: 'A moderator has taken it up and is looking into it.' },
  ACTION_REPORTED: { label: 'Action reported', icon: Hammer, tone: 'border-sage bg-sage text-text', meaning: 'Somebody says action was taken. Nobody has confirmed the result yet.' },
  RESOLVED: { label: 'Resolved', icon: CircleCheck, tone: 'border-primary bg-primary text-background', meaning: 'A moderator has seen enough to confirm that it was dealt with.' },
  CLOSED: { label: 'Closed', icon: Archive, tone: 'border-line bg-background text-muted', meaning: 'Withdrawn, rejected or finished, with the reason on record.' },
};

export const CLOSE_REASONS = {
  withdrawn: 'Withdrawn by the author',
  rejected: 'Rejected',
  concluded: 'Concluded',
  duplicate: 'Already raised elsewhere',
};

export const REPORT_REASONS = [
  { id: 'private', label: 'It shows private details', hint: 'An address, a phone number, or who an anonymous author is.' },
  { id: 'misleading', label: 'It is false or misleading', hint: 'Say what is wrong with it and how you know.' },
  { id: 'harassment', label: 'It targets or harasses a person' },
  { id: 'violence', label: 'It threatens or calls for violence' },
  { id: 'impersonation', label: 'It pretends to be somebody else' },
  { id: 'spam', label: 'It is spam or not a complaint' },
  { id: 'other', label: 'Something else' },
];
export const reportReason = (id) => REPORT_REASONS.find((r) => r.id === id)?.label || 'Something else';

export const COMPLAINT_SORTS = [
  { value: 'latest', label: 'Latest' },
  { value: 'supported', label: 'Most supported' },
  { value: 'discussed', label: 'Most discussed' },
  { value: 'updated', label: 'Recently updated' },
  { value: 'resolved', label: 'Recently resolved' },
];

export const COMPLAINT_LISTS = [
  { value: '', label: 'Everyone’s complaints' },
  { value: 'mine', label: 'Raised by me' },
  { value: 'supported', label: 'Supported by me' },
  { value: 'saved', label: 'Saved' },
  { value: 'following', label: 'Following' },
];

export const COMPLAINT_LIMITS = { title: [10, 120], description: [40, 4000], place: 60, comment: 1000, note: [10, 1000], files: 4, fileMb: 5 };

export const EMPTY_DRAFT = { title: '', category: '', description: '', area: '', city: '', state: '' };

// "Tank Bund, Hyderabad", or as much of it as is known.
export const placeOf = ({ area, city, state } = {}) => [area, city || state].filter(Boolean).join(', ');

export const isReviewer = (user) => user?.role === 'Moderator' || user?.role === 'Admin';
