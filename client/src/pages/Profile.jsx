import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { CalendarDays, MessageCircle } from 'lucide-react';
import toast from 'react-hot-toast';
import apiClient from '@/services/api';
import { debateService } from '@/services/debateService';
import useAuthStore from '@/store/useAuthStore';
import { useFeed, usePageTitle } from '@/hooks';
import { useCachedQuery } from '@/hooks/useCachedQuery';
import { TalkFeed } from '@/components/feed';
import {
  Avatar, Button, DebateCardSkeletons, EmptyState, ErrorState, Handoff, Mark, RowSkeletons, Skeleton, StatusBadge, Tabs,
} from '@/components/ui';
import { Page } from '@/layouts/Page';
import { DebateCard } from '@/features/debates/DebateCard';
import { SideChip } from '@/features/debates/SideChip';
import { parseArgument } from '@/lib/arguments';
import { compact, displayName, plural, timeAgo } from '@/lib/format';

const DebatesTab = ({ username, isSelf }) => {
  const { data, status, error, retry } = useCachedQuery({
    key: `debates:by:${username}`,
    fetcher: () => debateService.list({ username, sort: 'newest', limit: 20 }).then((res) => res.data.debates),
  });

  return (
    <Handoff isLoading={status === 'loading'} label="Loading debates" skeleton={<DebateCardSkeletons count={2} />}>
      {status === 'error' ? (
        <ErrorState title="The debates didn’t load" message={error?.message} onRetry={retry} />
      ) : !data?.length ? (
        <EmptyState title="No debates yet" action={isSelf && <Button to="/debates?new=1">Open a debate</Button>}>
          {isSelf ? 'Ask a question worth arguing about.' : `@${username} hasn’t opened a debate.`}
        </EmptyState>
      ) : (
        <div className="space-y-4">{data.map((d) => <DebateCard key={d._id} debate={d} />)}</div>
      )}
    </Handoff>
  );
};

const ArgumentRow = ({ arg }) => {
  const { kind, body } = parseArgument(arg.content);
  return (
    <li>
      <Link to={`/debates/${arg.debate._id}`} className="group block px-4 py-3.5 hover:bg-tint focus-visible:-outline-offset-2">
        <span className="flex flex-wrap items-center gap-2">
          <span className="min-w-0 flex-1 truncate font-semibold text-primary decoration-sage decoration-2 underline-offset-4 group-hover:underline">
            {arg.debate.title}
          </span>
          <span className="shrink-0 text-sm text-muted">{timeAgo(arg.createdAt)}</span>
        </span>
        <span className="mt-2 line-clamp-3 block text-pretty">{body}</span>
        <span className="mt-3 flex flex-wrap items-center gap-2 text-sm text-muted">
          <StatusBadge status={arg.debate.status} />
          {!arg.parentComment && <SideChip options={arg.debate.options} optionId={arg.optionId} />}
          {arg.references?.length > 0 && <Mark tone="ivory">Source added</Mark>}
          {arg.parentComment && (
            <span>{kind === 'challenge' ? 'Challenge to an argument' : kind === 'proof' ? 'Asked for proof' : 'Reply to an argument'}</span>
          )}
          {!arg.parentComment && (
            <span className="tabular ml-1">
              {plural(arg.reactionsCount?.like || 0, 'endorsement')}, {plural(arg.repliesCount || 0, 'reply', 'replies')}
            </span>
          )}
        </span>
      </Link>
    </li>
  );
};

const ArgumentsTab = ({ username, isSelf }) => {
  const { data, status, error, retry } = useCachedQuery({
    key: `argued:${username}`,
    fetcher: () => debateService.argumentsBy(username).then((res) => res.data.arguments),
  });

  return (
    <Handoff isLoading={status === 'loading'} label="Loading arguments" skeleton={<RowSkeletons count={4} isPanel />}>
      {status === 'error' ? (
        <ErrorState title="The arguments didn’t load" message={error?.message} onRetry={retry} />
      ) : !data?.length ? (
        <EmptyState title="No arguments yet" action={isSelf && <Button to="/debates">Find a debate</Button>}>
          {isSelf ? 'Pick a side somewhere and make your case.' : `@${username} hasn’t argued anywhere yet.`}
        </EmptyState>
      ) : (
        <ul className="panel">
          {data.map((arg) => <ArgumentRow key={arg._id} arg={arg} />)}
        </ul>
      )}
    </Handoff>
  );
};

const TalksTab = ({ username, isSelf }) => {
  const feed = useFeed({ author: username });
  return (
    <TalkFeed
      feed={feed}
      empty={(
        <EmptyState title="No talks yet" action={isSelf && <Button to="/home">Write a talk</Button>}>
          {isSelf ? 'Say something you actually believe.' : `@${username} hasn’t posted yet.`}
        </EmptyState>
      )}
    />
  );
};

const ProfileSkeleton = () => (
  <div>
    <div className="panel panel-first">
      <div className="p-4">
        <div className="flex items-start justify-between">
          <Skeleton className="h-20 w-20 !rounded-full" />
          <Skeleton className="h-9 w-28 !rounded-control" />
        </div>
        <Skeleton className="mt-3 h-6 w-48" />
        <Skeleton className="mt-2 h-4 w-28" />
        <Skeleton className="mt-3 h-4 w-4/5" />
        <Skeleton className="mt-4 h-4 w-72" />
      </div>
    </div>
    <Skeleton className="mt-(--page-gap) h-11 w-72 !rounded-control" />
  </div>
);

export default function Profile() {
  const { username } = useParams();
  usePageTitle(`@${username}`);
  const viewerId = useAuthStore((s) => s.user?._id);
  const { data: profile, error: loadError, status, retry: load, setData: setProfile } = useCachedQuery({
    key: `profile:${username}`,
    fetcher: () => apiClient.get(`/users/${encodeURIComponent(username)}`).then((res) => res.data),
  });
  const error = status === 'error' || loadError?.status === 404 ? loadError : null;
  const [tab, setTab] = useState('debates');
  const [followBusy, setFollowBusy] = useState(false);

  useEffect(() => setTab('debates'), [username]);

  const toggleFollow = async () => {
    if (!profile || followBusy) return;
    setFollowBusy(true);
    const wasFollowing = profile.isFollowing;
    setProfile((p) => ({
      ...p,
      isFollowing: !wasFollowing,
      stats: { ...p.stats, followerCount: Math.max(0, p.stats.followerCount + (wasFollowing ? -1 : 1)) },
    }));
    try {
      const res = await apiClient.post(`/users/${profile._id}/${wasFollowing ? 'unfollow' : 'follow'}`);
      setProfile((p) => ({ ...p, isFollowing: res.data.isFollowing, stats: { ...p.stats, followerCount: res.data.followerCount } }));
    } catch (err) {
      setProfile((p) => ({
        ...p,
        isFollowing: wasFollowing,
        stats: { ...p.stats, followerCount: Math.max(0, p.stats.followerCount + (wasFollowing ? 1 : -1)) },
      }));
      toast.error(err.message);
    } finally {
      setFollowBusy(false);
    }
  };

  if (error) {
    const isMissing = error.status === 404;
    return (
      <Page title="Profile" description={`@${username}`}>
        <ErrorState
          title={isMissing ? 'Nobody uses that name' : 'This profile didn’t load'}
          message={isMissing ? `There’s no ForReal account called @${username}.` : error.message}
          onRetry={isMissing ? undefined : load}
        />
      </Page>
    );
  }

  const isSelf = profile && (profile.isSelf || profile._id === viewerId);

  return (
    <Page title="Profile" description={`@${username}`}>
      <Handoff isLoading={!profile} label="Loading profile" skeleton={<ProfileSkeleton />}>
        {profile && (
          <div>
            <div className="panel panel-first">
              <header className="p-4">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <Avatar src={profile.profile?.avatar} username={profile.username} size="xl" />
                  <div className="flex gap-2">
                    {isSelf ? (
                      <Button to="/settings" variant="secondary" size="sm">Edit profile</Button>
                    ) : (
                      <>
                        <Button to={`/messages?user=${profile._id}`} variant="secondary" size="sm">
                          <MessageCircle size={17} strokeWidth={2} aria-hidden="true" /> Message
                        </Button>
                        <Button variant={profile.isFollowing ? 'secondary' : 'primary'} size="sm" onClick={toggleFollow} disabled={followBusy} aria-pressed={profile.isFollowing}>
                          {profile.isFollowing ? 'Following' : 'Follow'}
                        </Button>
                      </>
                    )}
                  </div>
                </div>

                <h2 className="mt-3 text-[1.25rem] [overflow-wrap:anywhere]">{displayName(profile)}</h2>
                <p className="leading-tight text-muted">@{profile.username}</p>
                {profile.profile?.bio ? (
                  <p className="mt-3 whitespace-pre-wrap text-pretty leading-[1.4] [overflow-wrap:anywhere]">{profile.profile.bio}</p>
                ) : isSelf && (
                  <p className="mt-3 text-muted">You haven’t written a bio. <Link to="/settings" className="link">Add one</Link></p>
                )}

                <dl className="mt-3 flex flex-wrap gap-x-6 gap-y-2 text-[0.9375rem] text-muted">
                  <div className="flex gap-1.5">
                    <dt className="order-2">{profile.stats.followerCount === 1 ? 'follower' : 'followers'}</dt>
                    <dd className="tabular font-semibold text-text">{compact(profile.stats.followerCount)}</dd>
                  </div>
                  <div className="flex gap-1.5">
                    <dt className="order-2">following</dt>
                    <dd className="tabular font-semibold text-text">{compact(profile.stats.followingCount)}</dd>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <CalendarDays size={16} strokeWidth={2} aria-hidden="true" />
                    <dt>Joined</dt>
                    <dd>{new Date(profile.createdAt).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</dd>
                  </div>
                </dl>
              </header>
            </div>

            <Tabs
              label="Profile sections"
              panelId="profile-panel"
              tabs={[
                { value: 'debates', label: 'Debates' },
                { value: 'arguments', label: 'Arguments' },
                { value: 'talks', label: 'Talks' },
              ]}
              value={tab}
              onChange={setTab}
              className="my-(--page-gap)"
            />

            <div id="profile-panel" role="tabpanel" aria-label={tab}>
              {tab === 'debates' && <DebatesTab username={profile.username} isSelf={isSelf} />}
              {tab === 'arguments' && <ArgumentsTab username={profile.username} isSelf={isSelf} />}
              {tab === 'talks' && <TalksTab username={profile.username} isSelf={isSelf} />}
            </div>
          </div>
        )}
      </Handoff>
    </Page>
  );
}
