import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { EyeOff, Fingerprint, MessageSquarePlus, MoreHorizontal, RotateCcw, Route } from 'lucide-react';
import toast from 'react-hot-toast';
import { Button, Menu, Modal } from '@/components/ui';
import { complaintService } from '@/services/complaintService';
import { displayName } from '@/lib/format';
import { ReasonDialog } from './Dialogs';
import { StatusDialog, UpdateDialog } from './ManageDialogs';
import { PersonAvatar } from './Person';

// What the author and the moderators can do on top of reading. Nobody else
// sees this, and the server checks every step again.
export const ManageBar = ({ complaint, permissions, isReviewer, onTimeline, onStatus, onModerated }) => {
  const [dialog, setDialog] = useState('');
  const [person, setPerson] = useState(null); // never remembered anywhere else
  const { canUpdate, canModerate, canViewIdentity, transitions = [] } = permissions;
  if (!complaint.isMine && !canModerate) return null;
  if (complaint.isMine && complaint.isRemoved) return null;
  const close = () => setDialog('');
  const { isRemoved } = complaint;

  const moderate = async (action, reason) => {
    const res = await complaintService.moderate(complaint._id, action, reason);
    toast.success(res.message);
    onModerated(res.data);
  };
  const items = [
    !isRemoved && { label: 'Remove complaint', icon: EyeOff, onSelect: () => setDialog('remove') },
    canViewIdentity && { label: 'Look up the author', icon: Fingerprint, onSelect: () => setDialog('identity') },
  ].filter(Boolean);

  return (
    <section className="block-x" aria-labelledby="manage-title">
      <h2 id="manage-title" className="text-lg">{canModerate ? 'You can review this' : 'This is your complaint'}</h2>
      <p className="mt-0.5 text-sm text-muted">
        {canModerate
          ? 'Everything you do here is recorded with your name.'
          : isReviewer
            ? 'Another moderator has to review it, because it is your own.'
            : 'Keep people up to date. Only a moderator can set it to under review or resolved.'}
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        {canUpdate && <Button variant="secondary" size="sm" onClick={() => setDialog('update')}><MessageSquarePlus size={18} aria-hidden="true" /> Add an update</Button>}
        {transitions.length > 0 && <Button variant="secondary" size="sm" onClick={() => setDialog('status')}><Route size={18} aria-hidden="true" /> Change status</Button>}
        {canModerate && isRemoved && <Button variant="secondary" size="sm" onClick={() => setDialog('restore')}><RotateCcw size={18} aria-hidden="true" /> Restore complaint</Button>}
        {canModerate && items.length > 0 && (
          <Menu label="More moderator actions" align="start" items={items} triggerClassName="icon-button">
            <MoreHorizontal size={20} aria-hidden="true" />
          </Menu>
        )}
      </div>

      <UpdateDialog isOpen={dialog === 'update'} onClose={close} complaint={complaint} onDone={onTimeline} />
      <StatusDialog isOpen={dialog === 'status'} onClose={close} complaint={complaint} transitions={transitions} onDone={onStatus} />
      {canModerate && (
        <>
          <ReasonDialog
            isOpen={dialog === 'remove'}
            onClose={close}
            title="Remove this complaint?"
            description="It disappears from every list. Its page shows your reason, and the author is told. Criticism of an institution is not a reason."
            hint="Everybody can read it. Name the rule that was broken."
            confirmLabel="Remove complaint"
            onSubmit={(reason) => moderate('remove', reason)}
          />
          <ReasonDialog
            isOpen={dialog === 'restore'}
            onClose={close}
            title="Restore this complaint?"
            description="It becomes public again with its comments and history. The author is told why."
            confirmLabel="Restore complaint"
            tone="primary"
            onSubmit={(reason) => moderate('restore', reason)}
          />
          <ReasonDialog
            isOpen={dialog === 'identity'}
            onClose={close}
            title="Look up the author?"
            description="The author asked not to be named. Your name and your reason are recorded before you see theirs. Don’t pass it on."
            label="Why do you need to know?"
            confirmLabel="Record and show"
            tone="primary"
            onSubmit={async (reason) => setPerson((await complaintService.viewIdentity(complaint._id, reason)).data.author)}
          />
          <Modal isOpen={Boolean(person)} onClose={() => setPerson(null)} size="sm" title="Raised by" footer={<Button onClick={() => setPerson(null)}>Close</Button>}>
            {person && (
              <Link to={`/profile/${person.username}`} className="flex items-center gap-3 rounded-control">
                <PersonAvatar person={person} isLink={false} />
                <span><span className="block font-bold">{displayName(person)}</span><span className="block text-muted">@{person.username}</span></span>
              </Link>
            )}
          </Modal>
        </>
      )}
    </section>
  );
};
