import React, { forwardRef, useEffect, useId, useImperativeHandle, useRef, useState } from 'react';
import useAuthStore from '@/store/useAuthStore';
import { debateService } from '@/services/debateService';
import { socketService } from '@/services/socket';
import { Button, FormAlert, Input, Mark } from '@/components/ui';
import { useSubmitState } from '@/hooks/useSubmitState';
import { hostname } from '@/lib/format';
import { MAX_ARGUMENT_LENGTH } from '@/lib/constants';
import { sideTone } from '@/lib/sides';

const isHttpUrl = (value) => {
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
};

// Rests as a single inviting line; the side, source and post controls appear
// once somebody starts writing.
export const ArgumentComposer = forwardRef(({ debate, onPosted }, ref) => {
  const username = useAuthStore((s) => s.user?.username);
  const [isExpanded, setIsExpanded] = useState(false);
  const [side, setSide] = useState(debate.userVote ? String(debate.userVote) : '');
  const [content, setContent] = useState('');
  const [source, setSource] = useState('');
  const [sourceError, setSourceError] = useState('');
  const [formError, setFormError] = useState('');
  const { state, run, isBusy } = useSubmitState();
  const typingTimer = useRef(null);
  const formRef = useRef(null);
  const textareaRef = useRef(null);
  const id = useId();
  const evidenceRequired = Boolean(debate.settings?.evidenceRequired);
  const remaining = MAX_ARGUMENT_LENGTH - content.length;

  // Default to the side the user voted for whenever their vote changes.
  useEffect(() => {
    if (debate.userVote) setSide(String(debate.userVote));
  }, [debate.userVote]);

  useEffect(() => () => clearTimeout(typingTimer.current), []);

  useImperativeHandle(ref, () => ({
    // Opens the composer already set to one side.
    argueFor: (optionId) => {
      setSide(String(optionId));
      setIsExpanded(true);
      formRef.current?.scrollIntoView({ block: 'center', behavior: 'smooth' });
      textareaRef.current?.focus({ preventScroll: true });
    },
  }), []);

  const emitTyping = () => {
    const socket = socketService.getSocket();
    if (!socket) return;
    if (!typingTimer.current) socket.emit('debate_typing', { debateId: debate._id, username });
    clearTimeout(typingTimer.current);
    typingTimer.current = setTimeout(() => {
      socket.emit('debate_stop_typing', { debateId: debate._id, username });
      typingTimer.current = null;
    }, 2500);
  };

  const submit = async (e) => {
    e.preventDefault();
    const text = content.trim();
    const url = source.trim();
    if (!text) return;
    if (url && !isHttpUrl(url)) {
      setSourceError('Use a full link that starts with https://');
      return;
    }
    if (evidenceRequired && !url) {
      setSourceError('This debate needs a source with every argument.');
      return;
    }
    setSourceError('');
    setFormError('');
    try {
      const res = await run(() => debateService.postArgument(debate._id, {
        content: text,
        optionId: side || undefined,
        referenceUrl: url || undefined,
      }));
      if (!res) return;
      setContent('');
      setSource('');
      clearTimeout(typingTimer.current);
      typingTimer.current = null;
      socketService.getSocket()?.emit('debate_stop_typing', { debateId: debate._id, username });
      onPosted(res.data);
    } catch (error) {
      if (/source/i.test(error.message)) setSourceError(error.message);
      else setFormError(error.message);
    }
  };

  const sides = [
    ...debate.options.map((opt, i) => ({ value: String(opt._id), label: opt.label, tone: sideTone(i) })),
    { value: '', label: 'No side', tone: null },
  ];
  const isOpen = isExpanded || content.length > 0;
  const hasValidSource = isHttpUrl(source.trim());

  return (
    <form
      ref={formRef}
      onSubmit={submit}
      noValidate
      onFocus={() => setIsExpanded(true)}
      className={`rounded-card border bg-background p-4 transition-colors sm:p-5 ${isOpen ? 'border-primary' : 'border-line-strong'}`}
    >
      <label htmlFor={`${id}-argument`} className="text-lg font-bold tracking-[-0.01em] text-primary">Make your case</label>
      <textarea
        ref={textareaRef}
        id={`${id}-argument`}
        value={content}
        onChange={(e) => {
          setContent(e.target.value);
          emitTyping();
        }}
        onKeyDown={(e) => {
          if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') submit(e);
        }}
        maxLength={MAX_ARGUMENT_LENGTH}
        rows={isOpen ? 4 : 1}
        placeholder="Say what you think, then why."
        className="mt-1.5 block w-full resize-none bg-transparent text-[1.0625rem] leading-relaxed focus-visible:outline-none"
      />

      {isOpen && (
        <div className="mt-3 animate-fade space-y-4 border-t border-line pt-4">
          <fieldset>
            <legend className="mb-2 text-sm font-semibold">Which side does this support?</legend>
            <div className="flex flex-wrap gap-2">
              {sides.map((s) => {
                const active = side === s.value;
                return (
                  <label
                    key={s.value || 'none'}
                    className={`inline-flex h-10 max-w-full cursor-pointer items-center gap-2 rounded-control border px-3 text-sm font-semibold transition-colors has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-primary pointer-coarse:h-11 ${
                      active ? 'border-primary bg-tint-strong text-primary ring-1 ring-primary' : 'border-line-strong hover:border-primary'
                    }`}
                  >
                    <input type="radio" name={`${id}-side`} value={s.value} checked={active} onChange={() => setSide(s.value)} className="sr-only" />
                    {s.tone && <span className={`h-3.5 w-3.5 shrink-0 rounded-[4px] border border-primary ${s.tone.fill}`} aria-hidden="true" />}
                    <span className="truncate">{s.label}</span>
                  </label>
                );
              })}
            </div>
          </fieldset>

          <div>
            <Input
              label={evidenceRequired ? 'Source (required here)' : 'Source (optional)'}
              type="url"
              inputMode="url"
              placeholder="https://"
              value={source}
              onChange={(e) => {
                setSource(e.target.value);
                if (sourceError) setSourceError('');
              }}
              onBlur={() => {
                if (source.trim() && !hasValidSource) setSourceError('Use a full link that starts with https://');
              }}
              hint={hasValidSource ? undefined : 'A study, article or dataset that backs up your claim.'}
              error={sourceError}
            />
            {hasValidSource && !sourceError && (
              <p className="mt-2 flex animate-fade items-center gap-2 text-sm text-muted">
                <Mark tone="ivory">Source added</Mark> <span className="truncate">{hostname(source.trim())}</span>
              </p>
            )}
          </div>

          <FormAlert>{formError}</FormAlert>
        </div>
      )}

      {/* Outside the block above, so "Posted" stays visible after the form empties. */}
      {(isOpen || state !== 'idle') && (
        <div className="mt-4 flex items-center justify-end gap-3">
          <span className={`tabular mr-auto text-sm ${remaining < 100 ? 'font-semibold text-text' : 'text-muted'}`}>
            {content.length > 0 && `${remaining} characters left`}
          </span>
          {!content && !source && !isBusy && state === 'idle' && (
            <Button variant="ghost" size="sm" onClick={() => { setIsExpanded(false); setSourceError(''); document.activeElement?.blur(); }}>
              Close
            </Button>
          )}
          <Button type="submit" size="sm" state={state} loadingLabel="Posting" successLabel="Posted" disabled={!content.trim()}>
            Post argument
          </Button>
        </div>
      )}
    </form>
  );
});

ArgumentComposer.displayName = 'ArgumentComposer';
