import React from 'react';
import { BadgeCheck, ExternalLink, Landmark, Megaphone, MessageSquareText } from 'lucide-react';
import { RichText } from '@/components/feed/TalkContent';
import { CLOSE_REASONS, COMPLAINT_STATUS } from '@/lib/complaints';
import { displayName, hostname, timeAgo } from '@/lib/format';
import { Evidence } from './Evidence';

// Four kinds of word, never mixed up: what the author says, what a moderator
// has checked, what an office answered, and a confirmed result.
const UPDATE_KINDS = {
  author: { icon: MessageSquareText, tone: 'border-line bg-background text-primary', title: 'The author added', about: 'The author’s word. Not verified.' },
  verified: { icon: BadgeCheck, tone: 'border-ivory bg-ivory text-primary', title: 'Verified information', about: 'Checked by a moderator.' },
  official: { icon: Landmark, tone: 'border-sage bg-sage text-text', title: 'Official response', about: 'The answer of an office, recorded by a moderator.' },
};

const titleOf = ({ to, role, closeReason }) => {
  if (to === 'RESOLVED') return 'Confirmed as resolved';
  if (to === 'ACTION_REPORTED') return role === 'Author' ? 'The author reports that action was taken' : 'Action reported';
  if (to === 'UNDER_REVIEW') return 'Taken up for review';
  if (to === 'OPEN') return 'Opened again';
  return `Closed: ${(CLOSE_REASONS[closeReason] || 'no longer open').toLowerCase()}`;
};

const describe = (entry) => {
  if (entry.type === 'update') return { ...UPDATE_KINDS[entry.kind], text: entry.text, link: entry.source?.url, source: entry.source?.name };
  const { icon, tone } = COMPLAINT_STATUS[entry.to];
  return {
    icon,
    tone,
    title: titleOf(entry),
    about: entry.to === 'ACTION_REPORTED' ? 'Reported, not confirmed yet.' : undefined,
    text: entry.note,
    link: entry.evidenceUrl,
  };
};

const Entry = ({ icon: Icon, tone, title, about, who, at, isLast, children }) => (
  <li className={`flex gap-3 sm:gap-4 ${isLast ? '' : 'pb-6'}`}>
    {/* As wide as the photo next to a post, so that the words of both start on one line. */}
    <div className="relative flex w-10 shrink-0 justify-center sm:w-12">
      {!isLast && <span className="absolute -bottom-6 top-10 w-px bg-line" aria-hidden="true" />}
      <span className={`flex h-10 w-10 items-center justify-center rounded-full border ${tone}`}><Icon size={20} aria-hidden="true" /></span>
    </div>
    <div className="min-w-0 flex-1">
      <h3 className="text-base leading-snug text-text">{title}</h3>
      <p className="text-sm text-muted">
        {who} · <time dateTime={at} title={new Date(at).toLocaleString()}>{timeAgo(at)}</time>
        {about && <> · {about}</>}
      </p>
      {children}
    </div>
  </li>
);

const whoOf = ({ role, by }) => {
  if (!by) return role === 'Author' ? 'Anonymous author' : role;
  return `${displayName(by)}, ${role.toLowerCase()}`;
};

// Everything that happened to a complaint, in order.
export const Timeline = ({ complaint, timeline, renderFileControls }) => {
  const { createdAt, author } = complaint;
  return (
    <ol>
      <Entry icon={Megaphone} tone="border-primary bg-background text-primary" title="Complaint published" who={author ? displayName(author) : 'Anonymous author'} at={createdAt} isLast={!timeline.length} />
      {timeline.map((entry, i) => {
        const { text, link, source, ...look } = describe(entry);
        return (
          <Entry key={entry._id} {...look} who={whoOf(entry)} at={entry.createdAt} isLast={i === timeline.length - 1}>
            {source && <p className="mt-1.5 font-semibold">{source}</p>}
            <RichText text={text} className={`${source ? 'mt-0.5' : 'mt-1.5'} text-pretty !leading-normal`} />
            {link && (
              <a href={link} target="_blank" rel="noopener noreferrer nofollow" className="link mt-1.5 inline-flex max-w-full items-center gap-1.5 text-sm">
                <ExternalLink size={15} aria-hidden="true" /> <span className="truncate">{hostname(link)}</span>
              </a>
            )}
            <Evidence files={entry.attachments} heldCount={entry.heldCount} isPrivate={complaint.isRemoved} renderControls={renderFileControls} className="mt-3" />
          </Entry>
        );
      })}
    </ol>
  );
};
