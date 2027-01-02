import React, { useId, useState } from 'react';
import toast from 'react-hot-toast';
import { Button, FormAlert, Modal, Textarea } from '@/components/ui';
import { useSubmitState } from '@/hooks/useSubmitState';
import { complaintService } from '@/services/complaintService';
import { COMPLAINT_LIMITS, REPORT_REASONS } from '@/lib/complaints';

// One choice out of a few, each with room for an explanation.
export const ChoiceList = ({ legend, name, options, value, onChange }) => (
  <fieldset>
    <legend className="text-sm font-semibold">{legend}</legend>
    <div className="mt-2 space-y-2">
      {options.map(({ id, label, hint, icon: Icon }) => (
        <label key={id} className="choice">
          <input type="radio" name={name} value={id} checked={value === id} onChange={() => onChange(id)} className="sr-only" />
          {Icon && <Icon size={20} className="mt-px shrink-0 text-primary" aria-hidden="true" />}
          <span className="min-w-0">
            <span className="block font-semibold leading-snug">{label}</span>
            {hint && <span className="mt-0.5 block text-sm text-muted">{hint}</span>}
          </span>
        </label>
      ))}
    </div>
  </fieldset>
);

// The form of a dialog lives only while it is open, so it starts empty and a
// half-written text is gone after closing.
const Form = ({ children, onSubmit, ...props }) => (
  <form
    onSubmit={(e) => {
      e.preventDefault();
      e.stopPropagation(); // a dialog can be opened from inside another form
      onSubmit();
    }}
    className="flex flex-col gap-5"
    noValidate
    {...props}
  >
    {children}
  </form>
);

const ReportForm = ({ id, complaintId, comment, run, onDone }) => {
  const [reason, setReason] = useState('');
  const [details, setDetails] = useState('');
  const [error, setError] = useState('');
  const submit = async () => {
    if (!reason) return setError('Choose what is wrong with it.');
    setError('');
    try {
      const res = await run(() => complaintService.report(complaintId, { reason, details: details.trim(), comment: comment?._id }));
      if (!res) return undefined;
      toast.success(res.message);
      return onDone();
    } catch (err) {
      return setError(err.message);
    }
  };
  return (
    <Form id={id} onSubmit={submit}>
      <ChoiceList legend="What is wrong with it?" name="report-reason" options={REPORT_REASONS} value={reason} onChange={setReason} />
      <Textarea label="Anything that helps (optional)" rows={3} maxLength={500} counter={`${details.length}/500`} value={details} onChange={(e) => setDetails(e.target.value)} />
      <FormAlert>{error}</FormAlert>
    </Form>
  );
};

export const ReportDialog = ({ isOpen, onClose, complaintId, comment }) => {
  const id = useId();
  const { state, run, isBusy } = useSubmitState();
  const close = () => !isBusy && onClose();
  return (
    <Modal
      isOpen={isOpen}
      onClose={close}
      title={comment ? 'Report this comment' : 'Report this complaint'}
      description="A moderator reads every report. Nobody else learns that you sent it. Criticism of an office is not a reason to remove something."
      footer={(
        <>
          <Button variant="ghost" onClick={close} disabled={isBusy}>Cancel</Button>
          <Button type="submit" form={id} state={state} loadingLabel="Sending" successLabel="Sent">Send report</Button>
        </>
      )}
    >
      <ReportForm id={id} complaintId={complaintId} comment={comment} run={run} onDone={onClose} />
    </Modal>
  );
};

const ReasonForm = ({ id, label, hint, run, onSubmit, onDone }) => {
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [min, max] = COMPLAINT_LIMITS.note;
  const submit = async () => {
    if (reason.trim().length < min) return setError(`Use at least ${min} characters.`);
    setError('');
    try {
      const done = await run(() => onSubmit(reason.trim()).then(() => true));
      return done && onDone();
    } catch (err) {
      return setError(err.message);
    }
  };
  return (
    <Form id={id} onSubmit={submit}>
      <Textarea
        label={label}
        hint={hint}
        error={error}
        rows={4}
        maxLength={max}
        value={reason}
        onChange={(e) => {
          setReason(e.target.value);
          setError('');
        }}
      />
    </Form>
  );
};

// For decisions that have to be explained. `onSubmit` gets the explanation and
// returns a promise; its error is shown here.
export const ReasonDialog = ({ isOpen, onClose, title, description, label = 'Reason', hint, confirmLabel, tone = 'danger', onSubmit }) => {
  const id = useId();
  const { state, run, isBusy } = useSubmitState();
  const close = () => !isBusy && onClose();
  return (
    <Modal
      isOpen={isOpen}
      onClose={close}
      title={title}
      description={description}
      footer={(
        <>
          <Button variant="ghost" onClick={close} disabled={isBusy}>Cancel</Button>
          <Button type="submit" form={id} variant={tone} state={state} loadingLabel="Saving">{confirmLabel}</Button>
        </>
      )}
    >
      <ReasonForm id={id} label={label} hint={hint} run={run} onSubmit={onSubmit} onDone={onClose} />
    </Modal>
  );
};
