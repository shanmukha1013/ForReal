import React, { useEffect, useId, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link } from 'react-router-dom';
import { ArrowBigUp, ArrowLeft, ArrowUpRight, EyeOff, UserRound } from 'lucide-react';
import toast from 'react-hot-toast';
import { Button, FormAlert, Modal } from '@/components/ui';
import { useSubmitState } from '@/hooks/useSubmitState';
import { complaintService } from '@/services/complaintService';
import useAuthStore from '@/store/useAuthStore';
import { confirmAction } from '@/store/useConfirmStore';
import { EMPTY_DRAFT, placeOf } from '@/lib/complaints';
import { compact } from '@/lib/format';
import { ComplaintStatus } from './Badges';
import { ComplaintCard } from './ComplaintCard';
import { ComplaintFields } from './ComplaintFields';
import { ChoiceList } from './Dialogs';
import { EvidencePicker } from './EvidencePicker';
import { useComplaintActions } from './useComplaintActions';
import { useComplaintOverview } from './useComplaintOverview';
import { useEvidence } from './useEvidence';

const IDENTITIES = [
  { id: 'profile', icon: UserRound, label: 'Publish with my profile', hint: 'Your name and photo stand next to it.' },
  {
    id: 'anonymous',
    icon: EyeOff,
    label: 'Publish anonymously',
    hint: 'Nobody sees your name, moderators included. ForReal still knows the account: an admin can look it up if the rules were broken, and every look is recorded.',
  },
];

const newId = () => crypto.randomUUID?.() || `${Date.now()}-${Math.random()}`;

// Somebody may have said it already. More support for one complaint does more
// than a second one, but the choice stays with the author.
const SimilarComplaints = ({ complaints, hasPlace, onSupport }) => (
  <section className="on-tint rounded-card bg-ivory px-4 py-4" aria-labelledby="similar-title">
    <h3 id="similar-title" className="text-lg">Similar complaints already exist{hasPlace && ' in this area'}</h3>
    <p className="mt-1">Would you like to support an existing complaint? You can still publish yours.</p>
    <ul className="mt-3 space-y-2">
      {complaints.map((c) => (
        <li key={c._id} className="rounded-control bg-background p-3">
          <Link to={`/complaints/${c._id}`} target="_blank" rel="noopener" className="font-semibold leading-snug text-primary hover:underline">
            {c.title} <ArrowUpRight size={16} className="inline-block align-[-0.15em]" aria-label="(opens in a new tab)" />
          </Link>
          <p className="mt-0.5 text-sm text-muted">{placeOf(c.location)}</p>
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
            <ComplaintStatus status={c.status} />
            {c.isMine
              ? <span className="text-sm font-semibold">This one is yours. Add an update to it instead.</span>
              : (
                <button type="button" className="stance !h-10 min-w-40" aria-pressed={c.isSupported} onClick={() => onSupport(c)}>
                  <ArrowBigUp size={18} className={c.isSupported ? 'fill-background' : ''} aria-hidden="true" />
                  {c.isSupported ? 'Supported' : 'Support'}
                  <span className="tabular ml-auto pl-2">{compact(c.supportCount)}</span>
                </button>
              )}
          </div>
        </li>
      ))}
    </ul>
  </section>
);

/*
 * Raising a complaint, in two steps: write it, then see it the way everybody
 * will, next to similar ones that are there already. What was written
 * survives until it is published or thrown away on purpose.
 */
export const RaiseComplaint = ({ isOpen, onClose, onPublished, onPatch }) => {
  const formId = useId();
  const user = useAuthStore((s) => s.user);
  const { data: overview } = useComplaintOverview({ enabled: isOpen });
  const form = useForm({ mode: 'onTouched', defaultValues: EMPTY_DRAFT });
  const evidence = useEvidence();
  const [identity, setIdentity] = useState('profile');
  const [review, setReview] = useState(null); // { draft, similar, clientId, since }: the second step
  const [problem, setProblem] = useState('');
  const checking = useSubmitState({ successFor: 0, errorFor: 0 });
  const publishing = useSubmitState();
  const topRef = useRef(null);
  const isAsking = useRef(false);
  const isAnonymous = identity === 'anonymous';
  const isReviewing = Boolean(review);

  const { toggle } = useComplaintActions({
    patch: (id, updates) => {
      onPatch(id, updates);
      setReview((r) => r && { ...r, similar: r.similar.map((c) => (c._id === id ? { ...c, ...updates } : c)) });
    },
  });

  // Each step starts at its top, for the eye and for the keyboard.
  const wasReviewing = useRef(false);
  useEffect(() => {
    if (wasReviewing.current === isReviewing) return;
    wasReviewing.current = isReviewing;
    topRef.current?.closest('.overflow-y-auto')?.scrollTo(0, 0);
    topRef.current?.focus({ preventScroll: true });
  }, [isReviewing]);

  const startOver = () => {
    form.reset(EMPTY_DRAFT);
    evidence.clear();
    setIdentity('profile');
    setReview(null);
    setProblem('');
  };

  const close = async () => {
    if (publishing.isBusy || isAsking.current) return;
    const isStarted = evidence.files.length > 0 || Object.values(form.getValues()).some((value) => value?.trim());
    if (isStarted) {
      isAsking.current = true;
      const ok = await confirmAction({
        title: 'Throw this complaint away?',
        message: 'What you wrote is not saved anywhere.',
        confirmLabel: 'Throw away',
        cancelLabel: 'Keep writing',
        tone: 'danger',
      });
      isAsking.current = false;
      if (!ok) return;
    }
    startOver();
    onClose();
  };

  const preview = async (draft) => {
    setProblem('');
    if (evidence.isPreparing) return setProblem('Your files are still being prepared. Try again in a moment.');
    try {
      const res = await checking.run(() => complaintService.check(draft));
      if (!res) return undefined;
      const { problems, similar } = res.data;
      if (!problems.length) return setReview({ draft, similar, clientId: newId(), since: Date.now() });
      problems.forEach(({ field, message }) => form.setError(field, { message }));
      return form.setFocus(problems[0].field);
    } catch (error) {
      return setProblem(error.message);
    }
  };

  const publish = async () => {
    if (Date.now() - review.since < 600) return; // the second click of a double click on Preview
    setProblem('');
    try {
      const { draft, clientId } = review;
      const res = await publishing.run(() => complaintService.create(evidence.toFormData({ ...draft, clientId, isAnonymous })));
      if (!res) return;
      toast.success('Your complaint is published.');
      startOver();
      onPublished(res.data);
    } catch (error) {
      setProblem(error.message);
    }
  };

  const asPublished = review && {
    _id: 'preview',
    title: review.draft.title.trim(),
    description: review.draft.description.trim(),
    category: review.draft.category,
    location: review.draft,
    status: 'OPEN',
    createdAt: new Date().toISOString(),
    author: isAnonymous ? null : user,
    isAnonymous,
    isMine: true,
    attachments: evidence.files.map(({ id, kind, name, size, url }) => ({
      _id: id, kind, name, size, url, isSensitive: evidence.isSensitive && kind === 'photo', state: kind === 'document' || evidence.isSensitive ? 'pending' : 'public',
    })),
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={close}
      size="lg"
      title={review ? 'This is how it will look' : 'Raise a complaint'}
      description={review ? undefined : 'Say what is wrong, where, and what would put it right.'}
      footer={review ? (
        <>
          <Button key="back" variant="ghost" onClick={() => setReview(null)} disabled={publishing.isBusy}><ArrowLeft size={18} aria-hidden="true" /> Edit</Button>
          <Button key="publish" onClick={publish} state={publishing.state} loadingLabel="Publishing" successLabel="Published">Publish Complaint</Button>
        </>
      ) : (
        <>
          <Button key="cancel" variant="ghost" onClick={close}>Cancel</Button>
          <Button key="preview" type="submit" form={formId} state={checking.state} loadingLabel="Checking" errorLabel="Preview">Preview</Button>
        </>
      )}
    >
      <div ref={topRef} tabIndex={-1} className="outline-none">
        {review ? (
          <div className="flex flex-col gap-5">
            {review.similar.length > 0 && <SimilarComplaints complaints={review.similar} hasPlace={Boolean(placeOf(review.draft).trim())} onSupport={(c) => toggle(c, 'support')} />}
            <div className="overflow-hidden rounded-card border border-line">
              <ComplaintCard complaint={asPublished} isPreview />
            </div>
            <ul className="list-disc space-y-1 pl-5 text-sm marker:text-sage">
              <li>Everybody can read it as soon as you publish it, and it gets a link of its own.</li>
              <li>It is shown as your account of what happened, not as something ForReal has verified.</li>
              <li>Once somebody supports it or comments, you can add updates but no longer change the text.</li>
              {isAnonymous && <li>Check that neither the text nor the photos give away who you are.</li>}
            </ul>
            <FormAlert>{problem}</FormAlert>
          </div>
        ) : (
          <form
            id={formId}
            onSubmit={form.handleSubmit(preview)}
            onPaste={(e) => {
              const pasted = Array.from(e.clipboardData?.files || []);
              if (!pasted.length) return;
              e.preventDefault();
              evidence.add(pasted);
            }}
            className="flex flex-col gap-5"
            noValidate
          >
            <ComplaintFields form={form} places={overview?.places} />
            <EvidencePicker evidence={evidence} />
            <ChoiceList legend="Who is it from?" name="identity" options={IDENTITIES} value={identity} onChange={setIdentity} />
            <FormAlert>{problem}</FormAlert>
          </form>
        )}
      </div>
    </Modal>
  );
};
