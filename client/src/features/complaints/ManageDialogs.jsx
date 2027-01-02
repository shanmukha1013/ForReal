import React, { useEffect, useId, useState } from 'react';
import { useForm } from 'react-hook-form';
import { BadgeCheck, Landmark } from 'lucide-react';
import { Button, FormAlert, Input, Modal, Textarea } from '@/components/ui';
import { useSubmitState } from '@/hooks/useSubmitState';
import { complaintService } from '@/services/complaintService';
import { CLOSE_REASONS, COMPLAINT_LIMITS, COMPLAINT_STATUS } from '@/lib/complaints';
import { ComplaintFields } from './ComplaintFields';
import { ChoiceList } from './Dialogs';
import { EvidencePicker } from './EvidencePicker';
import { useEvidence } from './useEvidence';

const [NOTE_MIN, NOTE_MAX] = COMPLAINT_LIMITS.note;
const noteProblem = (text) => (text.trim().length < NOTE_MIN ? `Use at least ${NOTE_MIN} characters.` : '');

const DialogFooter = ({ form, state, onClose, label, loadingLabel = 'Saving', isBusy }) => (
  <>
    <Button variant="ghost" onClick={onClose} disabled={isBusy}>Cancel</Button>
    <Button type="submit" form={form} state={state} loadingLabel={loadingLabel}>{label}</Button>
  </>
);

// The shared part of a form that explains something and may come with files.
const useExplainedForm = ({ run, send, onDone }) => {
  const evidence = useEvidence();
  const [note, writeNote] = useState('');
  const [errors, setErrors] = useState({});
  const setNote = (text) => {
    writeNote(text);
    if (errors.note && !noteProblem(text)) setErrors((found) => ({ ...found, note: '' }));
  };
  const submit = async (e, { check, fields }) => {
    e.preventDefault();
    const found = { note: noteProblem(note), ...check?.() };
    if (evidence.isPreparing) found.form = 'Your files are still being prepared. Try again in a moment.';
    setErrors(found);
    if (Object.values(found).some(Boolean)) return;
    try {
      const res = await run(() => send(evidence.toFormData(fields(note.trim()))));
      if (res) onDone(res.data);
    } catch (error) {
      setErrors({ form: error.message });
    }
  };
  return { evidence, note, setNote, errors, submit };
};

/* ---- Status ------------------------------------------------------------ */

// An author can report action, say that it did not help, or withdraw. What a
// status means for everybody else is for a moderator to decide.
const AUTHOR_MOVES = {
  OPEN: { label: 'Open it again', hint: 'What was done did not solve it.' },
  ACTION_REPORTED: { label: 'Action was taken', hint: 'Something was done. A moderator can confirm the result.' },
  CLOSED: { label: 'Withdraw the complaint', hint: 'It stays readable, but takes no more support.' },
};

const StatusForm = ({ id, complaint, transitions, run, onDone }) => {
  const isAuthor = complaint.isMine;
  const [status, setStatus] = useState('');
  const [closeReason, setCloseReason] = useState('');
  const [evidenceUrl, setEvidenceUrl] = useState('');
  const { evidence, note, setNote, errors, submit } = useExplainedForm({ run, onDone, send: (form) => complaintService.changeStatus(complaint._id, form) });
  const needsReason = status === 'CLOSED' && !isAuthor;
  const options = transitions.map((to) => {
    const { label, icon, meaning } = COMPLAINT_STATUS[to];
    return { id: to, icon, ...(isAuthor ? AUTHOR_MOVES[to] : { label, hint: meaning }) };
  });

  return (
    <form
      id={id}
      noValidate
      className="flex flex-col gap-5"
      onSubmit={(e) => submit(e, {
        check: () => ({ status: !status && 'Choose what changes.', closeReason: needsReason && !closeReason && 'Say why it is being closed.' }),
        fields: (text) => ({ status, note: text, evidenceUrl: evidenceUrl.trim(), closeReason: needsReason ? closeReason : '' }),
      })}
    >
      <ChoiceList legend={isAuthor ? 'What changed?' : 'New status'} name="status" options={options} value={status} onChange={setStatus} />
      {needsReason && (
        <ChoiceList
          legend="Why is it being closed?"
          name="close-reason"
          options={Object.entries(CLOSE_REASONS).filter(([reason]) => reason !== 'withdrawn').map(([reason, label]) => ({ id: reason, label }))}
          value={closeReason}
          onChange={setCloseReason}
        />
      )}
      <Textarea
        label="Explanation"
        hint="Everybody can read it, with the date and your role."
        placeholder={isAuthor ? 'What was done, when and by whom?' : 'What did you find out, and from whom?'}
        rows={4}
        maxLength={NOTE_MAX}
        counter={`${note.length}/${NOTE_MAX}`}
        error={errors.note}
        value={note}
        onChange={(e) => setNote(e.target.value)}
      />
      <Input label="Link that backs it up (optional)" type="url" inputMode="url" placeholder="https://" value={evidenceUrl} onChange={(e) => setEvidenceUrl(e.target.value)} />
      <EvidencePicker evidence={evidence} isReviewer={!isAuthor} />
      <FormAlert>{errors.status || errors.closeReason || errors.form}</FormAlert>
    </form>
  );
};

export const StatusDialog = ({ isOpen, onClose, complaint, transitions, onDone }) => {
  const id = useId();
  const { state, run, isBusy } = useSubmitState();
  const close = () => !isBusy && onClose();
  return (
    <Modal
      isOpen={isOpen}
      onClose={close}
      title="Change the status"
      description="The change is recorded and can’t be edited later."
      footer={<DialogFooter form={id} state={state} onClose={close} isBusy={isBusy} label="Change status" />}
    >
      <StatusForm id={id} complaint={complaint} transitions={transitions} run={run} onDone={(data) => { onDone(data); onClose(); }} />
    </Modal>
  );
};

/* ---- Updates ----------------------------------------------------------- */

const REVIEWER_KINDS = [
  { id: 'verified', icon: BadgeCheck, label: 'Verified information', hint: 'Something you have checked yourself. Say how.' },
  { id: 'official', icon: Landmark, label: 'Official response', hint: 'What an office or institution answered. Name it, and link to the answer if there is one.' },
];

const UpdateForm = ({ id, complaint, run, onDone }) => {
  const isAuthor = complaint.isMine;
  const [kind, setKind] = useState('verified');
  const [source, setSource] = useState({ name: '', url: '' });
  const { evidence, note, setNote, errors, submit } = useExplainedForm({ run, onDone, send: (form) => complaintService.addUpdate(complaint._id, form) });
  const needsSource = !isAuthor && kind === 'official';

  return (
    <form
      id={id}
      noValidate
      className="flex flex-col gap-5"
      onSubmit={(e) => submit(e, {
        check: () => ({ source: needsSource && !source.name.trim() && 'Name the office or person who responded.' }),
        fields: (text) => ({ text, ...(!isAuthor && { kind, sourceName: source.name.trim(), sourceUrl: source.url.trim() }) }),
      })}
    >
      {!isAuthor && <ChoiceList legend="What is it?" name="update-kind" options={REVIEWER_KINDS} value={kind} onChange={setKind} />}
      <Textarea
        label={isAuthor ? 'What is new?' : 'What should people know?'}
        rows={5}
        maxLength={NOTE_MAX}
        counter={`${note.length}/${NOTE_MAX}`}
        error={errors.note}
        value={note}
        onChange={(e) => setNote(e.target.value)}
      />
      {!isAuthor && (
        <div className="grid gap-4 sm:grid-cols-2">
          <Input
            label={needsSource ? 'Who responded?' : 'Source (optional)'}
            placeholder="City lighting department"
            maxLength={120}
            error={errors.source}
            value={source.name}
            onChange={(e) => setSource((s) => ({ ...s, name: e.target.value }))}
          />
          <Input label="Link (optional)" type="url" inputMode="url" placeholder="https://" value={source.url} onChange={(e) => setSource((s) => ({ ...s, url: e.target.value }))} />
        </div>
      )}
      <EvidencePicker evidence={evidence} isReviewer={!isAuthor} />
      <FormAlert>{errors.form}</FormAlert>
    </form>
  );
};

export const UpdateDialog = ({ isOpen, onClose, complaint, onDone }) => {
  const id = useId();
  const { state, run, isBusy } = useSubmitState();
  const close = () => !isBusy && onClose();
  return (
    <Modal
      isOpen={isOpen}
      onClose={close}
      title="Add an update"
      description={complaint.isMine ? 'It joins the history of your complaint, marked as the author’s word.' : 'It joins the history, marked as what it is.'}
      footer={<DialogFooter form={id} state={state} onClose={close} isBusy={isBusy} label="Add update" loadingLabel="Adding" />}
    >
      <UpdateForm id={id} complaint={complaint} run={run} onDone={(data) => { onDone(data); onClose(); }} />
    </Modal>
  );
};

/* ---- Correcting the text ------------------------------------------------ */

export const EditDialog = ({ isOpen, onClose, complaint, places, onDone }) => {
  const id = useId();
  const { state, run, isBusy } = useSubmitState();
  const [problem, setProblem] = useState('');
  const { title, description, category, location } = complaint;
  const form = useForm({ mode: 'onTouched', defaultValues: { title, description, category, ...location } });
  const { reset } = form;
  const close = () => !isBusy && onClose();

  useEffect(() => {
    if (!isOpen) return;
    reset({ title, description, category, ...location });
    setProblem('');
  }, [isOpen, reset, title, description, category, location]);

  const save = async (draft) => {
    setProblem('');
    try {
      const res = await run(() => complaintService.edit(complaint._id, draft));
      if (!res) return;
      onDone(res.data);
      onClose();
    } catch (error) {
      setProblem(error.message);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={close}
      size="lg"
      title="Edit your complaint"
      description="This works until somebody supports it, comments or takes it up."
      footer={<DialogFooter form={id} state={state} onClose={close} isBusy={isBusy} label="Save" />}
    >
      <form id={id} onSubmit={form.handleSubmit(save)} className="flex flex-col gap-5" noValidate>
        <ComplaintFields form={form} places={places} />
        <FormAlert>{problem}</FormAlert>
      </form>
    </Modal>
  );
};
