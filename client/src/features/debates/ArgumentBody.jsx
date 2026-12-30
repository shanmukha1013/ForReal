import React from 'react';
import { ArrowUpRight } from 'lucide-react';
import { RichText } from '@/components/feed/TalkContent';
import { Mark } from '@/components/ui';
import { hostname, linkPath } from '@/lib/format';
import { parseArgument } from '@/lib/arguments';

const KIND_LABEL = { challenge: 'Challenge', proof: 'Needs proof' };

// An argument's text. Challenges show the passage they answer first.
export const ArgumentBody = ({ content, isReply = false }) => {
  const { kind, quote, body } = parseArgument(content);
  return (
    <div>
      {isReply && KIND_LABEL[kind] && <Mark tone="terracotta" className="mb-2">{KIND_LABEL[kind]}</Mark>}
      {quote && (
        <blockquote className="mb-2 rounded-control bg-tint px-3 py-2 text-sm italic text-muted">“{quote}”</blockquote>
      )}
      <RichText text={body} className={`leading-relaxed ${isReply ? 'text-[0.9375rem]' : 'text-base'}`} />
    </div>
  );
};

// Evidence sits apart from the claim it supports, and shows where it leads.
export const Sources = ({ references, onIvory = false }) =>
  references?.length ? (
    <ul className="mt-3 space-y-2">
      {references.map((ref) => (
        <li key={ref.url}>
          <a
            href={ref.url}
            target="_blank"
            rel="noopener noreferrer nofollow"
            className={`group/source flex items-center gap-3 rounded-control px-3 py-2.5 text-sm text-primary ${onIvory ? 'bg-background' : 'bg-ivory'}`}
          >
            <span className="min-w-0 flex-1">
              <span className="block font-semibold">
                Source: <span className="underline decoration-sage decoration-[1.5px] underline-offset-4 group-hover/source:decoration-primary">{hostname(ref.url) || ref.title || 'link'}</span>
              </span>
              {linkPath(ref.url) && <span className="mt-0.5 block truncate text-[0.8125rem] text-text">{linkPath(ref.url)}</span>}
            </span>
            <ArrowUpRight size={17} strokeWidth={2.25} className="shrink-0" aria-hidden="true" />
            <span className="sr-only">(opens in a new tab)</span>
          </a>
        </li>
      ))}
    </ul>
  ) : null;
