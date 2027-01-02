import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Bell, BellRing, EyeOff, Info } from 'lucide-react';
import toast from 'react-hot-toast';
import { ComplaintStatus } from '@/features/complaints/Badges';
import { Comments } from '@/features/complaints/Comments';
import { ComplaintCard } from '@/features/complaints/ComplaintCard';
import { ComplaintRail } from '@/features/complaints/ComplaintRail';
import { ReasonDialog } from '@/features/complaints/Dialogs';
import { ManageBar } from '@/features/complaints/ManageBar';
import { EditDialog } from '@/features/complaints/ManageDialogs';
import { Timeline } from '@/features/complaints/Timeline';
import { forgetComplaints, patchEverywhere } from '@/features/complaints/complaintCache';
import { useComplaintActions } from '@/features/complaints/useComplaintActions';
import { useComplaintOverview } from '@/features/complaints/useComplaintOverview';
import { Button, ComplaintSkeletons, EmptyState, ErrorState, Handoff } from '@/components/ui';
import { Page } from '@/layouts/Page';
import { usePageTitle, useSocketEvent } from '@/hooks';
import { useCachedQuery } from '@/hooks/useCachedQuery';
import { complaintService } from '@/services/complaintService';
import useAuthStore from '@/store/useAuthStore';
import { confirmAction } from '@/store/useConfirmStore';
import { categoryOf, isReviewer, placeOf } from '@/lib/complaints';
import { plural } from '@/lib/format';
import { complaintQuery } from '@/lib/queries';

const FileControls = ({ file, isMine, canModerate, onRemove, onApprove, onReject }) => (
  <>
    {isMine && <button type="button" className="post-action" onClick={onRemove}>Delete file</button>}
    {canModerate && file.state !== 'public' && <button type="button" className="post-action !text-primary" onClick={onApprove}>Show to everybody</button>}
    {canModerate && file.state !== 'rejected' && <button type="button" className="post-action" onClick={onReject}>{file.state === 'public' ? 'Hide' : 'Keep hidden'}</button>}
  </>
);

const Related = ({ complaints }) => (
  <section aria-labelledby="related-title">
    <h2 id="related-title" className="block-title text-xl">Related complaints</h2>
    <ul className="rows">
      {complaints.map((c) => (
        <li key={c._id}>
          <Link to={`/complaints/${c._id}`} className="row row-link flex items-center justify-between gap-4 focus-visible:-outline-offset-2">
            <span className="min-w-0">
              <span className="line-clamp-2 font-semibold leading-snug">{c.title}</span>
              <span className="mt-0.5 block truncate text-sm text-muted">{[placeOf(c.location) || categoryOf(c.category).label, plural(c.supportCount, 'supporter')].join(' · ')}</span>
            </span>
            <ComplaintStatus status={c.status} />
          </Link>
        </li>
      ))}
    </ul>
  </section>
);

// Everything about one complaint, on an address that can be shared.
export default function ComplaintView() {
  const { id } = useParams();
  const { hash } = useLocation();
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const { data, status, error, retry, setData } = useCachedQuery(complaintQuery(id), { freshFor: 1500 });
  const overview = useComplaintOverview();
  const [isEditing, setIsEditing] = useState(false);
  const [rejected, setRejected] = useState(null); // a file about to be kept out of public view
  const [news, setNews] = useState(0);
  const boxRef = useRef(null);
  const complaint = data?.complaint;
  const permissions = data?.permissions || {};
  const isGone = Boolean(complaint?.isRemoved && !complaint.title);
  const isReady = Boolean(complaint) && !isGone;
  usePageTitle(complaint?.title || 'Complaint');

  const patch = useCallback((complaintId, updates) => {
    patchEverywhere(complaintId, updates);
    setData((d) => (d?.complaint?._id === complaintId ? { ...d, complaint: { ...d.complaint, ...updates } } : d));
  }, [setData]);
  const leave = useCallback(() => navigate('/complaints', { replace: true }), [navigate]);
  const actions = useComplaintActions({ patch, onGone: leave, onBlocked: leave });

  // Whoever is told about a change while reading sees it happen here.
  useSocketEvent('notification', (notification) => {
    if (notification.entityModel !== 'Complaint' || notification.entity !== id) return;
    retry();
    setNews((n) => n + 1);
  });

  // A link to the history or the comments goes there once there is something
  // to go to.
  useEffect(() => {
    if (!isReady || !hash) return undefined;
    const frame = requestAnimationFrame(() => document.getElementById(hash.slice(1))?.scrollIntoView());
    return () => cancelAnimationFrame(frame);
  }, [isReady, hash, id]);

  const goBack = () => (window.history.state?.idx > 0 ? navigate(-1) : navigate('/complaints'));
  const count = (change) => patch(id, { commentsCount: Math.max(0, complaint.commentsCount + change) });

  const refreshAll = (updates) => {
    forgetComplaints();
    setData((d) => ({ ...d, ...updates }));
    retry(); // what may be done next has changed as well
  };

  // A file belongs to the complaint or to one entry of its history.
  const changeFile = (fileId, update) => {
    const inFiles = (holder) => {
      const file = holder.attachments?.find((f) => f._id === fileId);
      if (!file) return holder;
      const next = update(file);
      const wasHeld = file.state === 'pending' && next?.state !== 'pending';
      return {
        ...holder,
        attachments: holder.attachments.flatMap((f) => (f._id === fileId ? (next ? [next] : []) : [f])),
        heldCount: Math.max(0, holder.heldCount - (wasHeld ? 1 : 0)),
      };
    };
    setData((d) => ({ ...d, complaint: inFiles(d.complaint), timeline: d.timeline.map(inFiles) }));
    forgetComplaints();
  };
  const deleteFile = async (file) => {
    const ok = await confirmAction({ title: 'Delete this file?', message: 'It is taken off your complaint for good.', confirmLabel: 'Delete file', tone: 'danger' });
    if (!ok) return;
    try {
      await complaintService.removeFile(file._id);
      changeFile(file._id, () => null);
    } catch (err) {
      toast.error(err.message);
    }
  };
  const reviewFile = async (file, action, reason) => {
    const res = await complaintService.reviewFile(file._id, action, reason);
    changeFile(file._id, (f) => ({ ...f, ...res.data }));
  };
  const renderFileControls = (complaint?.isMine && !complaint.isRemoved) || permissions.canModerate
    ? (file) => (
      <FileControls
        file={file}
        isMine={complaint.isMine}
        canModerate={permissions.canModerate}
        onRemove={() => deleteFile(file)}
        onApprove={() => reviewFile(file, 'approve').catch((err) => toast.error(err.message))}
        onReject={() => setRejected(file)}
      />
    )
    : undefined;

  const follows = complaint?.isFollowing;

  return (
    <Page
      title="Complaint"
      aside={<ComplaintRail />}
      leading={(
        <button type="button" onClick={goBack} className="icon-button -ml-2" aria-label="Back">
          <ArrowLeft size={20} aria-hidden="true" />
        </button>
      )}
      actions={isReady && !complaint.isMine && !complaint.isRemoved && (
        <Button size="sm" variant={follows ? 'sage' : 'secondary'} aria-pressed={follows} onClick={() => actions.toggle(complaint, 'follow')} className="mr-2">
          {follows ? <BellRing size={18} aria-hidden="true" /> : <Bell size={18} aria-hidden="true" />} {follows ? 'Following' : 'Follow'}
        </Button>
      )}
    >
      <Handoff isLoading={status === 'loading'} label="Loading complaint" skeleton={<ComplaintSkeletons count={1} />}>
        {status === 'error' ? (
          <ErrorState
            title={error?.status === 404 ? 'This complaint doesn’t exist' : 'This complaint didn’t load'}
            message={error?.status === 404 ? 'Its author may have deleted it.' : error?.message}
            onRetry={error?.status === 404 ? undefined : retry}
          />
        ) : isGone ? (
          <EmptyState title="A moderator removed this complaint" action={<Button to="/complaints" variant="secondary" size="sm">All complaints</Button>}>
            {complaint.removedReason}
          </EmptyState>
        ) : isReady && (
          <>
            <ComplaintCard
              complaint={complaint}
              actions={actions}
              isPage
              onComment={() => boxRef.current ? boxRef.current.focus() : document.getElementById('comments')?.scrollIntoView()}
              onEdit={permissions.canEdit ? () => setIsEditing(true) : undefined}
              renderFileControls={renderFileControls}
            />
            <p className="on-tint flex items-start gap-2.5 border-y border-line bg-tint px-(--page-pad) py-3 text-sm text-muted">
              <Info size={18} className="mt-px shrink-0 text-primary" aria-hidden="true" />
              <span>This is the author’s account. ForReal has not verified it, and support says that people want it dealt with, not that it is proven.</span>
            </p>

            <ManageBar
              complaint={complaint}
              permissions={permissions}
              isReviewer={isReviewer(user)}
              onTimeline={({ timeline }) => {
                toast.success('Update added.');
                refreshAll({ timeline });
              }}
              onStatus={({ complaint: changed, timeline }) => {
                toast.success('Status changed.');
                refreshAll({ complaint: changed, timeline });
              }}
              onModerated={(changed) => refreshAll({ complaint: changed })}
            />

            <section id="history" className="block-x scroll-mt-(--shell-bar) !pb-6" aria-labelledby="history-title">
              <h2 id="history-title" className="mb-4 text-xl">What has happened</h2>
              <Timeline complaint={complaint} timeline={data.timeline} renderFileControls={renderFileControls} />
            </section>

            {complaint.isRemoved ? (
              <p className="block-x flex items-center gap-2 text-sm text-muted"><EyeOff size={18} aria-hidden="true" /> Comments are not shown while a complaint is removed.</p>
            ) : (
              <Comments key={id} complaint={complaint} news={news} canModerate={isReviewer(user)} onCount={count} signIn={actions.signIn} boxRef={boxRef} />
            )}
            {data.related.length > 0 && <Related complaints={data.related} />}

            {permissions.canEdit && (
              <EditDialog
                isOpen={isEditing}
                onClose={() => setIsEditing(false)}
                complaint={complaint}
                places={overview.data?.places}
                onDone={(edited) => {
                  toast.success('Complaint saved.');
                  refreshAll({ complaint: edited });
                }}
              />
            )}
            <ReasonDialog
              isOpen={Boolean(rejected)}
              onClose={() => setRejected(null)}
              title={rejected?.state === 'public' ? 'Hide this file?' : 'Keep this file hidden?'}
              description="Only the author and moderators will be able to open it. The author is told why."
              confirmLabel={rejected?.state === 'public' ? 'Hide file' : 'Keep hidden'}
              onSubmit={(reason) => reviewFile(rejected, 'reject', reason)}
            />
          </>
        )}
      </Handoff>
    </Page>
  );
}
