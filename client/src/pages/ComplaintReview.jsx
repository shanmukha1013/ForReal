import React, { useCallback, useEffect, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { ArrowLeft, Flag } from 'lucide-react';
import toast from 'react-hot-toast';
import { RichText } from '@/components/feed/TalkContent';
import { ComplaintStatus } from '@/features/complaints/Badges';
import { ReasonDialog } from '@/features/complaints/Dialogs';
import { Evidence } from '@/features/complaints/Evidence';
import { PersonName } from '@/features/complaints/Person';
import { forgetComplaints } from '@/features/complaints/complaintCache';
import { Button, EmptyState, ErrorState, Handoff, RowSkeletons } from '@/components/ui';
import { Page } from '@/layouts/Page';
import { usePageTitle } from '@/hooks';
import { complaintService } from '@/services/complaintService';
import useAuthStore from '@/store/useAuthStore';
import { isReviewer, placeOf, reportReason } from '@/lib/complaints';
import { plural, timeAgo } from '@/lib/format';

const ComplaintTitle = ({ complaint }) => (
  <div className="flex items-start justify-between gap-3">
    <div className="min-w-0">
      <h3 className="text-lg leading-snug"><Link to={`/complaints/${complaint._id}`} className="hover:underline">{complaint.title}</Link></h3>
      {placeOf(complaint.location) && <p className="text-sm text-muted">{placeOf(complaint.location)}</p>}
    </div>
    <ComplaintStatus status={complaint.status} />
  </div>
);

const ReportedItem = ({ item, onRemove, onDismiss }) => {
  const { complaint, comment, reasons, details, count, firstAt } = item;
  return (
    <li className="row !py-5">
      <p className="mb-2 flex items-center gap-1.5 text-sm text-muted"><Flag size={15} aria-hidden="true" /> {plural(count, 'report')} since {timeAgo(firstAt)}</p>
      <ComplaintTitle complaint={complaint} />
      {comment && (
        <blockquote className="mt-3 border-l-2 border-line pl-3">
          <p className="flex items-baseline gap-1.5"><PersonName person={comment.author} byAuthor={comment.isByAuthor} /></p>
          <RichText text={comment.content} className="!leading-normal" />
        </blockquote>
      )}
      <ul className="mt-3 flex flex-wrap gap-2">
        {Object.entries(reasons).map(([reason, n]) => (
          <li key={reason} className="rounded-chip border border-line px-2 py-1 text-sm font-medium">{reportReason(reason)}{n > 1 && <span className="tabular text-muted"> × {n}</span>}</li>
        ))}
      </ul>
      {details.length > 0 && <ul className="mt-2 space-y-1">{details.map((text, i) => <li key={i} className="break-words">“{text}”</li>)}</ul>}
      <div className="mt-4 flex flex-wrap gap-2">
        <Button size="sm" variant="secondary" onClick={onDismiss}>Nothing wrong with it</Button>
        {!complaint.isRemoved && <Button size="sm" variant="danger" onClick={onRemove}>{comment ? 'Remove comment' : 'Remove complaint'}</Button>}
      </div>
    </li>
  );
};

// What is waiting for a moderator: reports, and files nobody else can see yet.
export default function ComplaintReview() {
  usePageTitle('Review');
  const mayReview = useAuthStore((s) => isReviewer(s.user));
  // Kept on this page only: reports are nobody else's business on a shared device.
  const [queue, setQueue] = useState({ status: 'loading' });
  const [pending, setPending] = useState(null); // { kind: 'item' | 'file', item }

  const load = useCallback(async () => {
    try {
      const { data } = await complaintService.queue();
      setQueue({ status: 'ready', ...data });
    } catch (error) {
      setQueue({ status: 'error', error });
    }
  }, []);
  useEffect(() => {
    if (mayReview) load();
  }, [mayReview, load]);

  if (!mayReview) return <Navigate to="/complaints" replace />;
  const { reports = [], files = [] } = queue;

  const done = (message) => {
    toast.success(message);
    forgetComplaints();
    load();
  };
  const attempt = (request, message) => request.then(() => done(message)).catch((error) => toast.error(error.message));
  const dismiss = (item) => attempt(complaintService.dismissReports(item.complaint._id, item.comment?._id), 'Reports closed.');
  const approve = (file) => attempt(complaintService.reviewFile(file._id, 'approve'), 'The file is public now.');

  const removeItem = async (reason) => {
    const { complaint, comment } = pending.item;
    if (comment) await complaintService.removeComment(complaint._id, comment._id, reason);
    else await complaintService.moderate(complaint._id, 'remove', reason);
    done(comment ? 'Comment removed.' : 'Complaint removed.');
  };
  const rejectFile = async (reason) => {
    await complaintService.reviewFile(pending.item._id, 'reject', reason);
    done('The file stays hidden.');
  };

  return (
    <Page
      title="Review"
      description="Reports and evidence waiting for a moderator."
      leading={<Link to="/complaints" className="icon-button -ml-2" aria-label="Back to the Complaint Box"><ArrowLeft size={20} aria-hidden="true" /></Link>}
    >
      <Handoff isLoading={queue.status === 'loading'} label="Loading what is waiting" skeleton={<RowSkeletons count={4} isPanel />}>
        {queue.status === 'error' ? (
          <ErrorState title="This didn’t load" message={queue.error.message} onRetry={load} />
        ) : !reports.length && !files.length ? (
          <EmptyState title="Nothing is waiting" action={<Button to="/complaints" variant="secondary" size="sm">Back to the complaints</Button>}>
            You get a notification when something is reported or evidence needs a look.
          </EmptyState>
        ) : (
          <>
            {reports.length > 0 && (
              <section aria-labelledby="reports-title">
                <h2 id="reports-title" className="block-title text-xl">Reported</h2>
                <ul className="rows border-t border-line">
                  {reports.map((item) => <ReportedItem key={item._id} item={item} onDismiss={() => dismiss(item)} onRemove={() => setPending({ kind: 'item', item })} />)}
                </ul>
              </section>
            )}
            {files.length > 0 && (
              <section aria-labelledby="files-title">
                <h2 id="files-title" className="block-title text-xl">Evidence to check</h2>
                <ul className="rows border-t border-line">
                  {files.map((file) => (
                    <li key={file._id} className="row !py-5">
                      <ComplaintTitle complaint={file.complaint} />
                      <Evidence files={[file]} className="mt-3 max-w-lg" />
                      <p className="mt-3 text-sm text-muted">Does it show an address, a phone number, a face or a document of somebody who didn’t agree to it?</p>
                      <div className="mt-3 flex flex-wrap gap-2">
                        <Button size="sm" variant="secondary" onClick={() => approve(file)}>Show to everybody</Button>
                        <Button size="sm" variant="danger" onClick={() => setPending({ kind: 'file', item: file })}>Keep hidden</Button>
                      </div>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </>
        )}
      </Handoff>

      <ReasonDialog
        isOpen={pending?.kind === 'item'}
        onClose={() => setPending(null)}
        title={pending?.item.comment ? 'Remove this comment?' : 'Remove this complaint?'}
        description="Your reason is shown in its place, and the writer is told. Criticism of an institution is not a reason."
        confirmLabel="Remove"
        onSubmit={removeItem}
      />
      <ReasonDialog
        isOpen={pending?.kind === 'file'}
        onClose={() => setPending(null)}
        title="Keep this file hidden?"
        description="Only the author and moderators will be able to open it. The author is told why."
        confirmLabel="Keep hidden"
        onSubmit={rejectFile}
      />
    </Page>
  );
}
