import React from 'react';
import { Link } from 'react-router-dom';
import { UserRound } from 'lucide-react';
import { Avatar } from '@/components/ui';
import { displayName } from '@/lib/format';

const SIZES = { sm: ['h-8 w-8', 16], md: ['h-10 w-10', 20], lg: ['h-12 w-12 max-sm:h-10 max-sm:w-10', 22] };

// Somebody's photo, or the same plain figure for everybody without a name.
export const PersonAvatar = ({ person, size = 'lg', isLink = true }) => {
  if (!person) {
    const [box, icon] = SIZES[size];
    return (
      <span className={`inline-flex shrink-0 items-center justify-center rounded-full bg-tint-strong text-primary ${box}`} aria-hidden="true">
        <UserRound size={icon} />
      </span>
    );
  }
  const avatar = <Avatar src={person.profile?.avatar} username={person.username} size={size} className={size === 'lg' ? 'max-sm:!h-10 max-sm:!w-10' : ''} />;
  // The name next to it is the same link.
  return isLink
    ? <Link to={`/profile/${person.username}`} className="h-fit shrink-0 rounded-full" tabIndex={-1} aria-hidden="true">{avatar}</Link>
    : avatar;
};

// `byAuthor` adds who the nameless person is where that is public knowledge.
export const PersonName = ({ person, isMine = false, byAuthor = false, isLink = true }) => {
  if (!person) {
    return (
      <span className="shrink-0 font-bold">
        {byAuthor ? 'Anonymous author' : 'Anonymous'}
        {isMine && <span className="font-normal text-muted"> (you)</span>}
      </span>
    );
  }
  const name = displayName(person);
  return (
    <>
      {isLink
        ? <Link to={`/profile/${person.username}`} className="truncate rounded-chip font-bold hover:underline">{name}</Link>
        : <span className="truncate font-bold">{name}</span>}
      <span className="min-w-0 shrink-[9999] truncate text-muted">@{person.username}</span>
    </>
  );
};
