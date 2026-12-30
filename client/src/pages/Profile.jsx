import React, { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { CalendarDays, MessageCircle } from 'lucide-react';
import toast from 'react-hot-toast';
import apiClient from '@/services/api';
import { debateService } from '@/services/debateService';
import useAuthStore from '@/store/useAuthStore';
import { useFeed, usePageTitle } from '@/hooks';
import { TalkFeed } from '@/components/feed';
import {
  Avatar, Button, DebateCardSkeletons, EmptyState, ErrorState, Handoff, Mark, RowSkeletons, Skeleton, StatusBadge, Tabs,
} from '@/components/ui';
import { DebateCard } from '@/features/debates/DebateCard';
import { SideChip } from '@/features/debates/SideChip';
import { parseArgument } from '@/lib/arguments';
import { compact, displayName, plural, timeAgo } from '@/lib/format';

const DebatesTab = ({ username, isSelf }) => {
  const [state, setState] = useState({ status: 'loading', debates: [] });
  useEffect(() => {
    let cancelled = false;
    debateService.list({ username, sort: 'newest', limit: 20 })
      .then((res) => !cancelled && setState({ status: 'ready', debates: res.data.debates }))
      .catch((error) => !cancelled && setState({ status: 'error', error: error.message, debates: [] }));
    return () => {
      cancelled = true;
    };
  }, [username]);

  return (
    <Handoff isLoading={state.status === 'loading'} label="Loading debates" skeleton={<DebateCardSkeletons count={2} />}>
      {state.status === 'error' ? (
        <ErrorState title="The debates didn’t load" message={state.error} />
      ) : !state.debates.length ? (
        <EmptyState title="No debates yet" action={isSelf && <Button to="/debates?new=1">Open a debate</Button>}>
          {isSelf ? 'Ask a question worth arguing about.' : `@${username} hasn’t opened a debate.`}
        </EmptyState>
      ) : (
        <div className="space-y-4">{state.debates.map((d) => <DebateCard key={d._id} debate={d} />)}</div>
      )}
    </Handoff>
  );
};

const ArgumentRow = ({ arg }) => {
  const { kind, body } = parseArgument(arg.content);
  return (
    <li>
      <Link to={`/debates/${arg.debate._id}`} className="group block py-5">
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
  const [state, setState] = useState({ status: 'loading', items: [] });
  useEffect(() => {
    let cancelled = false;
    debateService.argumentsBy(username)
      .then((res) => !cancelled && setState({ status: 'ready', items: res.data.arguments }))
      .catch((error) => !cancelled && setState({ status: 'error', error: error.message, items: [] }));
    return () => {
      cancelled = true;
    };
  }, [username]);

  return (
    <Handoff isLoading={state.status === 'loading'} label="Loading arguments" skeleton={<RowSkeletons count={4} />}>
      {state.status === 'error' ? (
        <ErrorState title="The arguments didn’t load" message={state.error} />
      ) : !state.items.length ? (
        <EmptyState title="No arguments yet" action={isSelf && <Button to="/debates">Find a debate</Button>}>
          {isSelf ? 'Pick a side somewhere and make your case.' : `@${username} hasn’t argued anywhere yet.`}
        </EmptyState>
      ) : (
        <ul className="divide-y divide-line">
          {state.items.map((arg) => <ArgumentRow key={arg._id} arg={arg} />)}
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
    <div className="flex items-start justify-between">
      <Skeleton className="h-24 w-24 !rounded-full sm:h-28 sm:w-28" />
      <Skeleton className="h-10 w-28 !rounded-control" />
    </div>
    <Skeleton className="mt-6 h-9 w-56" />
    <Skeleton className="mt-2.5 h-4 w-28" />
    <Skeleton className="mt-5 h-5 w-4/5" />
    <Skeleton className="mt-6 h-4 w-72" />
    <Skeleton className="mt-10 h-11 w-72 !rounded-control" />
  </div>
);

export default function Profile() {
  const { username } = useParams();
  usePageTitle(`@${username}`);
  const viewerId = useAuthStore((s) => s.user?._id);
  const [profile, setProfile] = useState(null);
  const [error, setError] = useState(null);
  const [tab, setTab] = useState('debates');
  const [followBusy, setFollowBusy] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    try {
      const res = await apiClient.get(`/users/${encodeURIComponent(username)}`);
      setProfile(res.data);
    } catch (err) {
      setError(err);
    }
  }, [username]);

  useEffect(() => {
    setProfile(null);
    setTab('debates');
    load();
  }, [load]);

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
      <ErrorState
        title={isMissing ? 'Nobody uses that name' : 'This profile didn’t load'}
        message={isMissing ? `There’s no ForReal account called @${username}.` : error.message}
        onRetry={isMissing ? undefined : load}
      />
    );
  }

  const isSelf = profile && (profile.isSelf || profile._id === viewerId);

  return (
    <Handoff isLoading={!profile} label="Loading profile" skeleton={<ProfileSkeleton />}>
      {profile && (
        <div>
          <header>
            <div className="flex flex-wrap items-start justify-between gap-4">
              <Avatar src={profile.profile?.avatar} username={profile.username} size="2xl" />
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

            <h1 className="mt-5 text-[2rem] [overflow-wrap:anywhere] sm:text-4xl">{displayName(profile)}</h1>
            <p className="mt-0.5 text-muted">@{profile.username}</p>
            {profile.profile?.bio ? (
              <p className="mt-4 max-w-[60ch] whitespace-pre-wrap text-pretty text-[17px] [overflow-wrap:anywhere]">{profile.profile.bio}</p>
            ) : isSelf && (
              <p className="mt-4 text-muted">You haven’t written a bio. <Link to="/settings" className="link">Add one</Link></p>
            )}

            <dl className="mt-5 flex flex-wrap gap-x-6 gap-y-2 text-[15px] text-muted">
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
            className="mb-6 mt-9"
          />

          <div id="profile-panel" role="tabpanel" aria-label={tab}>
            {tab === 'debates' && <DebatesTab username={profile.username} isSelf={isSelf} />}
            {tab === 'arguments' && <ArgumentsTab username={profile.username} isSelf={isSelf} />}
            {tab === 'talks' && <TalksTab username={profile.username} isSelf={isSelf} />}
          </div>
        </div>
      )}
    </Handoff>
  );
}
