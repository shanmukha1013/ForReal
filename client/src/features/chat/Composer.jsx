import React, { Suspense, forwardRef, lazy, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from 'react';
import { Camera, Check, FileText, ImagePlus, Mic, Plus, SendHorizontal, Smile, Trash2, X } from 'lucide-react';
import toast from 'react-hot-toast';
import { Menu } from '@/components/ui';
import { duration, summarize } from './chatFormat';
import { Quote } from './MessageBubble';
import { DOCUMENT_ACCEPT, PHOTO_TYPES } from './prepareFile';
import { canRecord, useVoiceRecorder } from './useVoiceRecorder';

const loadPicker = () => import('./EmojiPicker');
const EmojiPicker = lazy(loadPicker);
const isTouch = () => window.matchMedia('(pointer: coarse)').matches;

const Recording = ({ recorder, onSend }) => (
  <div className="flex min-h-12 flex-1 items-center gap-3" role="group" aria-label="Recording a voice message">
    <button type="button" onClick={recorder.cancel} className="icon-button" aria-label="Delete recording"><Trash2 size={20} aria-hidden="true" /></button>
    <div className="flex h-12 flex-1 items-center gap-3 rounded-full bg-background px-4">
      <span
        className="h-3 w-3 shrink-0 rounded-full bg-text transition-transform duration-100"
        style={{ transform: `scale(${1 + recorder.level * 1.1})` }}
        aria-hidden="true"
      />
      <span className="tabular font-semibold" role="timer">{duration(recorder.seconds)}</span>
      <span className="truncate text-sm text-muted">{recorder.isFull ? 'Five minutes is the longest it can be' : 'Recording'}</span>
    </div>
    <button type="button" onClick={onSend} className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-primary text-background transition-transform hover:bg-primary-hover active:scale-95" aria-label="Send voice message">
      <SendHorizontal size={21} aria-hidden="true" />
    </button>
  </div>
);

export const Composer = forwardRef(({
  value, onChange, onSend, onVoice, onFiles, onTyping,
  replyTo, onCancelReply, editing, onCancelEdit, userId, other,
}, ref) => {
  const [isPickerOpen, setIsPickerOpen] = useState(false);
  const inputRef = useRef(null);
  const formRef = useRef(null);
  const photoRef = useRef(null);
  const cameraRef = useRef(null);
  const documentRef = useRef(null);
  const recorder = useVoiceRecorder();
  const { isRecording } = recorder;
  const hasText = value.trim().length > 0;

  useImperativeHandle(ref, () => ({ focus: () => inputRef.current?.focus({ preventScroll: true }) }), []);

  useLayoutEffect(() => {
    const input = inputRef.current;
    if (!input) return;
    input.style.height = 'auto';
    input.style.height = `${Math.min(input.scrollHeight, 168)}px`;
  }, [value, isRecording]);

  // A computer keeps the cursor ready; on a phone that would raise the keyboard.
  useEffect(() => {
    if (!isTouch()) inputRef.current?.focus({ preventScroll: true });
  }, []);
  useEffect(() => {
    if (replyTo || editing) inputRef.current?.focus({ preventScroll: true });
  }, [replyTo, editing]);

  useEffect(() => {
    if (!isPickerOpen) return undefined;
    const close = (e) => {
      if (e.type === 'keydown' ? e.key === 'Escape' : !formRef.current?.contains(e.target)) setIsPickerOpen(false);
    };
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', close);
    return () => {
      document.removeEventListener('pointerdown', close);
      document.removeEventListener('keydown', close);
    };
  }, [isPickerOpen]);

  // Lets the other person see "recording" while it lasts.
  useEffect(() => {
    if (!isRecording) return undefined;
    onTyping(true);
    const timer = setInterval(() => onTyping(true), 2500);
    return () => clearInterval(timer);
  }, [isRecording, onTyping]);

  const insert = (emoji) => {
    const input = inputRef.current;
    const start = input.selectionStart ?? value.length;
    const end = input.selectionEnd ?? start;
    onChange(value.slice(0, start) + emoji + value.slice(end));
    requestAnimationFrame(() => {
      const caret = start + emoji.length;
      input.setSelectionRange(caret, caret);
      if (!isTouch()) input.focus({ preventScroll: true });
    });
  };

  const submit = (e) => {
    e?.preventDefault();
    if (!hasText) return;
    onSend(value.trim());
    setIsPickerOpen(false);
    inputRef.current?.focus({ preventScroll: true });
  };

  const record = async () => {
    try {
      await recorder.start();
    } catch (error) {
      toast.error(error?.name === 'NotAllowedError'
        ? 'Allow the microphone in your browser to send voice messages.'
        : 'No microphone was found.');
    }
  };

  const sendRecording = async () => {
    const recording = await recorder.stop();
    if (recording) onVoice(recording);
    else toast('That was too short. Tap the microphone, speak, then send.');
  };

  const pick = (e) => {
    const files = [...e.target.files];
    e.target.value = '';
    if (files.length) onFiles(files);
  };

  const attachItems = [
    { label: 'Photos', icon: ImagePlus, onSelect: () => photoRef.current.click() },
    ...(isTouch() ? [{ label: 'Camera', icon: Camera, onSelect: () => cameraRef.current.click() }] : []),
    { label: 'Document', icon: FileText, onSelect: () => documentRef.current.click() },
  ];

  return (
    <form ref={formRef} onSubmit={submit} className="relative z-10 shrink-0 border-t border-line bg-tint px-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-2 sm:px-3">
      {isPickerOpen && (
        <div className="absolute bottom-full left-0 z-20 w-full p-2 sm:w-[26rem]">
          <Suspense fallback={<div className="h-[23rem] rounded-card border border-line bg-background shadow-float" />}>
            <EmojiPicker onPick={insert} />
          </Suspense>
        </div>
      )}

      {(replyTo || editing) && (
        <div className="mb-2 flex items-center gap-2 pl-1">
          {editing ? (
            <div className="min-w-0 flex-1 rounded-[0.5rem] bg-text/8 px-2.5 py-1.5 text-sm">
              <span className="block font-bold text-primary">Editing your message</span>
              <span className="block truncate">{summarize(editing, userId).text}</span>
            </div>
          ) : <Quote message={replyTo} userId={userId} other={other} className="min-w-0 flex-1" />}
          <button type="button" onClick={editing ? onCancelEdit : onCancelReply} className="icon-button" aria-label={editing ? 'Stop editing' : 'Cancel reply'}>
            <X size={20} aria-hidden="true" />
          </button>
        </div>
      )}

      {isRecording ? <Recording recorder={recorder} onSend={sendRecording} /> : (
        <div className="flex items-end gap-1.5">
          <div className="flex min-w-0 flex-1 items-end rounded-[1.55rem] border border-line bg-background px-1 focus-within:border-sage">
            <button
              type="button"
              onPointerEnter={loadPicker}
              onClick={() => setIsPickerOpen((open) => !open)}
              className="icon-button my-0.5 !rounded-full"
              aria-label="Emoji"
              aria-expanded={isPickerOpen}
            >
              <Smile size={22} aria-hidden="true" />
            </button>
            <label htmlFor="message-input" className="sr-only">Message</label>
            <textarea
              id="message-input"
              ref={inputRef}
              value={value}
              onChange={(e) => {
                onChange(e.target.value);
                onTyping(false);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing && !isTouch()) submit(e);
                if (e.key === 'Escape' && !isPickerOpen) {
                  if (editing) onCancelEdit();
                  else if (replyTo) onCancelReply();
                }
              }}
              onPaste={(e) => {
                const files = [...e.clipboardData.files].filter((f) => PHOTO_TYPES.includes(f.type));
                if (!files.length) return;
                e.preventDefault();
                onFiles(files);
              }}
              rows={1}
              maxLength={2000}
              placeholder="Type a message"
              className="max-h-42 min-w-0 flex-1 resize-none bg-transparent px-1.5 py-2.5 leading-[1.4] focus-visible:outline-none"
            />
            {!editing && (
              <Menu items={attachItems} label="Attach a file" triggerClassName="icon-button my-0.5 !rounded-full">
                <Plus size={23} aria-hidden="true" />
              </Menu>
            )}
          </div>
          {hasText || editing || !canRecord() ? (
            <button
              type="submit"
              disabled={!hasText}
              // Keeps the phone's keyboard open while sending.
              onPointerDown={(e) => e.preventDefault()}
              className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-primary text-background transition-[background-color,transform] hover:bg-primary-hover active:scale-95 disabled:opacity-50"
              aria-label={editing ? 'Save changes' : 'Send message'}
            >
              {editing ? <Check size={22} strokeWidth={2.75} aria-hidden="true" /> : <SendHorizontal size={21} aria-hidden="true" />}
            </button>
          ) : (
            <button type="button" onClick={record} className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-primary text-background transition-[background-color,transform] hover:bg-primary-hover active:scale-95" aria-label="Record a voice message">
              <Mic size={22} aria-hidden="true" />
            </button>
          )}
        </div>
      )}
      <input ref={photoRef} type="file" accept={PHOTO_TYPES.join(',')} multiple hidden onChange={pick} aria-label="Choose photos" />
      <input ref={cameraRef} type="file" accept="image/*" capture="environment" hidden onChange={pick} aria-label="Take a photo" />
      <input ref={documentRef} type="file" accept={DOCUMENT_ACCEPT} hidden onChange={pick} aria-label="Choose a document" />
    </form>
  );
});
Composer.displayName = 'Composer';
