import React, { useEffect, useImperativeHandle, useRef, useState, forwardRef } from 'react';
import { ImagePlus, X } from 'lucide-react';
import toast from 'react-hot-toast';
import useAuthStore from '@/store/useAuthStore';
import { talkService } from '@/services/talkService';
import { Avatar } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';
import { useSubmitState } from '@/hooks/useSubmitState';
import { MAX_TALK_LENGTH } from '@/lib/constants';

const MAX_IMAGES = 4;
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const ACCEPTED = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];

export const CreateTalk = forwardRef(({ onOptimistic, onCreated, onFailed, starters = [] }, ref) => {
  const user = useAuthStore((s) => s.user);
  const [content, setContent] = useState('');
  const [files, setFiles] = useState([]); // [{ file, url }]
  const { state, run, isBusy: isPosting } = useSubmitState();
  const textareaRef = useRef(null);
  const fileInputRef = useRef(null);
  const filesRef = useRef(files);
  filesRef.current = files;

  useImperativeHandle(ref, () => ({ focus: () => textareaRef.current?.focus() }), []);

  // Release object URLs when the composer unmounts.
  useEffect(() => () => filesRef.current.forEach((f) => URL.revokeObjectURL(f.url)), []);

  // Auto-grow the textarea.
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 320)}px`;
  }, [content]);

  const length = content.length;
  // A borrowed opening is not a post until somebody finishes it.
  const isUnfinished = starters.some((s) => s.trim() === content.trim());
  const canPost = (content.trim().length > 0 || files.length > 0) && !isUnfinished && length <= MAX_TALK_LENGTH && !isPosting;

  const addFiles = (event) => {
    const picked = Array.from(event.target.files || []);
    event.target.value = '';
    if (!picked.length) return;
    if (files.length + picked.length > MAX_IMAGES) return toast.error(`Up to ${MAX_IMAGES} images per talk.`);
    if (picked.some((f) => !ACCEPTED.includes(f.type))) return toast.error('Use JPG, PNG, WEBP or GIF images.');
    if (picked.some((f) => f.size > MAX_IMAGE_BYTES)) return toast.error('Each image must be under 5 MB.');
    setFiles((prev) => [...prev, ...picked.map((file) => ({ file, url: URL.createObjectURL(file) }))]);
    return undefined;
  };

  const removeFile = (index) => {
    setFiles((prev) => {
      URL.revokeObjectURL(prev[index].url);
      return prev.filter((_, i) => i !== index);
    });
  };

  const submit = async () => {
    if (!canPost) return;
    const text = content.trim();
    const attached = files;
    const tempId = `temp-${Date.now()}`;

    onOptimistic?.({
      _id: tempId,
      content: text,
      author: user,
      media: attached.map((f) => ({ url: f.url, type: 'image' })),
      reactionsCount: { like: 0, dislike: 0, agree: 0, disagree: 0 },
      userReaction: null,
      commentsCount: 0,
      bookmarksCount: 0,
      isBookmarked: false,
      createdAt: new Date().toISOString(),
      isOptimistic: true,
    });
    setContent('');
    setFiles([]);

    try {
      const formData = new FormData();
      formData.append('content', text);
      attached.forEach((f) => formData.append('media', f.file));
      const res = await run(() => talkService.createTalk(formData));
      onCreated?.(tempId, res.data);
      attached.forEach((f) => URL.revokeObjectURL(f.url));
    } catch (error) {
      onFailed?.(tempId);
      // Give the draft back so nothing the user wrote is lost.
      setContent(text);
      setFiles(attached);
      toast.error(error.message || 'Could not post your talk.');
      textareaRef.current?.focus();
    }
  };

  return (
    <section className="-mx-4 -mt-4 border-b border-line px-4 pb-2.5 pt-3" aria-label="Write a talk">
      <div className="flex gap-3">
        <Avatar src={user?.profile?.avatar} username={user?.username} size="md" />
        <div className="min-w-0 flex-1">
          <label htmlFor="composer" className="sr-only">Write a talk</label>
          <textarea
            id="composer"
            ref={textareaRef}
            value={content}
            onChange={(e) => setContent(e.target.value)}
            onKeyDown={(e) => {
              if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') submit();
            }}
            rows={1}
            maxLength={MAX_TALK_LENGTH}
            placeholder="What do you think, and why?"
            className="block w-full resize-none bg-transparent py-1.5 text-[1.25rem] leading-snug focus-visible:outline-none"
          />

          {files.length > 0 && (
            <div className={`mt-3 grid gap-2 ${files.length === 1 ? 'grid-cols-1' : 'grid-cols-2'}`}>
              {files.map((f, i) => (
                <div key={f.url} className="relative aspect-video overflow-hidden rounded-control border border-line">
                  <img src={f.url} alt={`Attachment ${i + 1}`} className="h-full w-full object-cover" />
                  <button
                    type="button"
                    onClick={() => removeFile(i)}
                    className="icon-button absolute right-1.5 top-1.5 !h-9 !w-9 !bg-background shadow-raise"
                    aria-label={`Remove attachment ${i + 1}`}
                  >
                    <X size={17} strokeWidth={2.25} />
                  </button>
                </div>
              ))}
            </div>
          )}

          {starters.length > 0 && !content && !files.length && (
            <div className="mt-2 flex gap-2 max-sm:-mr-4 max-sm:overflow-x-auto max-sm:py-1 max-sm:pr-4 max-sm:[scrollbar-width:none] sm:flex-wrap" role="group" aria-label="Ways to start">
              {starters.map((text) => (
                <button
                  key={text}
                  type="button"
                  onClick={() => {
                    setContent(text);
                    requestAnimationFrame(() => {
                      textareaRef.current?.focus();
                      textareaRef.current?.setSelectionRange(text.length, text.length);
                    });
                  }}
                  className="shrink-0 rounded-full bg-tint-strong px-3 py-1 text-left text-sm font-medium text-primary transition-colors hover:bg-ivory pointer-coarse:py-2.5"
                >
                  {text.trim().replace(/:$/, '')}
                </button>
              ))}
            </div>
          )}

          <div className="mt-2 flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={files.length >= MAX_IMAGES || isPosting}
              className="action -ml-2.5"
            >
              <ImagePlus size={18} strokeWidth={2} aria-hidden="true" /> Add image
            </button>
            <input
              ref={fileInputRef}
              type="file"
              className="hidden"
              accept={ACCEPTED.join(',')}
              multiple
              onChange={addFiles}
              aria-label="Attach images"
            />
            <div className="flex items-center gap-3">
              {length > 0 && (
                <span className={`tabular text-sm ${length > MAX_TALK_LENGTH - 100 ? 'font-semibold text-text' : 'text-muted'}`}>
                  {MAX_TALK_LENGTH - length}
                  <span className="sr-only"> characters left</span>
                </span>
              )}
              <Button size="sm" onClick={submit} disabled={!canPost && state === 'idle'} state={state} loadingLabel="Posting" successLabel="Posted">
                Post
              </Button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
});

CreateTalk.displayName = 'CreateTalk';
