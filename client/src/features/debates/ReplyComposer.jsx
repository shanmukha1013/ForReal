import React, { useEffect, useId, useRef, useState } from 'react';
import { Button } from '@/components/ui';
import { useSubmitState } from '@/hooks/useSubmitState';
import { composeReply } from '@/lib/arguments';
import { MAX_ARGUMENT_LENGTH } from '@/lib/constants';

const MODES = {
  plain: {
    label: 'Your reply',
    placeholder: 'Respond to the argument, not the person.',
    submit: 'Post reply',
  },
  challenge: {
    label: 'Your challenge',
    placeholder: 'What does this get wrong, or leave out?',
    submit: 'Post challenge',
    variant: 'terracotta',
  },
  proof: {
    label: 'What needs proof?',
    hint: 'The author is notified, and your question stays with the argument.',
    initial: 'Where does this claim come from?',
    submit: 'Ask for proof',
    variant: 'terracotta',
  },
};

export const ReplyComposer = ({ kind, quote, onCancel, onSubmit }) => {
  const mode = MODES[kind];
  const [text, setText] = useState(mode.initial || '');
  const { state, run } = useSubmitState();
  const ref = useRef(null);
  const id = useId();
  const prefixLength = composeReply({ kind, quote, text: '' }).length;

  useEffect(() => {
    ref.current?.focus();
    ref.current?.select();
  }, []);

  const submit = async (e) => {
    e.preventDefault();
    const value = text.trim();
    if (!value) return;
    // onSubmit reports its own errors; the button only needs the outcome.
    await run(() => onSubmit(composeReply({ kind, quote, text: value }))).catch(() => {});
  };

  return (
    <form onSubmit={submit} className="mt-3 animate-fade rounded-control border border-line bg-background p-3">
      <label className="text-sm font-semibold" htmlFor={id}>{mode.label}</label>
      {quote && <p className="mt-1.5 rounded-control bg-tint px-3 py-2 text-sm italic text-muted">“{quote}”</p>}
      <textarea
        ref={ref}
        id={id}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Escape') onCancel();
          if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') submit(e);
        }}
        maxLength={MAX_ARGUMENT_LENGTH - prefixLength}
        rows={3}
        placeholder={mode.placeholder}
        className="field mt-2 resize-y"
      />
      {mode.hint && <p className="mt-1.5 text-sm text-muted">{mode.hint}</p>}
      <div className="mt-3 flex justify-end gap-2">
        <Button variant="ghost" size="sm" onClick={onCancel}>Cancel</Button>
        <Button type="submit" size="sm" variant={mode.variant || 'primary'} state={state} loadingLabel="Posting" disabled={!text.trim()}>
          {mode.submit}
        </Button>
      </div>
    </form>
  );
};
