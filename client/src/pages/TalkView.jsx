import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { talkService } from '@/services/talkService';
import { TalkCard } from '@/components/feed';
import { ErrorState, Handoff, TalkSkeletons } from '@/components/ui';
import { usePageTitle, useTalkActions } from '@/hooks';
import { dropCache } from '@/lib/cache';

export default function TalkView() {
  usePageTitle('Talk');
  const { talkId } = useParams();
  const navigate = useNavigate();
  const [talk, setTalk] = useState(null);
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const res = await talkService.getTalk(talkId);
      setTalk(res.data);
    } catch (err) {
      setError(err);
    }
  }, [talkId]);

  useEffect(() => {
    setTalk(null);
    load();
  }, [load]);

  const talks = useMemo(() => (talk ? [talk] : []), [talk]);
  const updateTalk = useCallback((id, updates) => setTalk((t) => (t && t._id === id ? { ...t, ...updates } : t)), []);
  const removeTalk = useCallback(() => {
    dropCache('feed');
    navigate('/home', { replace: true });
  }, [navigate]);
  const actions = useTalkActions({ talks, updateTalk, removeTalk });

  return (
    <div>
      <button
        type="button"
        onClick={() => (window.history.length > 1 ? navigate(-1) : navigate('/home'))}
        className="action -ml-2.5 !text-sm"
      >
        <ArrowLeft size={17} strokeWidth={2.25} aria-hidden="true" /> Back
      </button>
      <h1 className="sr-only">Talk</h1>

      {error ? (
        <ErrorState
          title={error.status === 404 ? 'This talk doesn’t exist' : 'This talk didn’t load'}
          message={error.status === 404 ? 'Its author may have deleted it.' : error.message}
          onRetry={error.status === 404 ? undefined : load}
        />
      ) : (
        <Handoff isLoading={!talk} label="Loading talk" skeleton={<TalkSkeletons count={1} />}>
          {talk && (
            <div className="-mx-4 border-b border-line">
            <TalkCard
              talk={talk}
              onReaction={actions.handleReaction}
              onBookmark={actions.handleBookmark}
              onDelete={actions.handleDelete}
              onUpdate={actions.handleUpdate}
              onPatch={updateTalk}
              defaultCommentsOpen
            />
            </div>
          )}
        </Handoff>
      )}
    </div>
  );
}
