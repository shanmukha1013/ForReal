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
  const [isDropTarget, setIsDropTarget] = useState(false);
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

  // Images can be chosen, pasted or dropped. All of them pass the same checks.
  const addFiles = (picked) => {
    if (!picked.length || isPosting) return undefined;
    if (files.length + picked.length > MAX_IMAGES) return toast.error(`Up to ${MAX_IMAGES} images per talk.`);
    if (picked.some((f) => !ACCEPTED.includes(f.type))) return toast.error('Use JPG, PNG, WEBP or GIF images.');
    if (picked.some((f) => f.size > MAX_IMAGE_BYTES)) return toast.error('Each image must be under 5 MB.');
    setFiles((prev) => [...prev, ...picked.map((file) => ({ file, url: URL.createObjectURL(file) }))]);
    return undefined;
  };

  const onPaste = (e) => {
    const images = Array.from(e.clipboardData?.files || []);
    if (!images.length) return;
    e.preventDefault();
    addFiles(images);
  };

  const hasFiles = (e) => Array.from(e.dataTransfer?.types || []).includes('Files');
  const onDragOver = (e) => {
    if (!hasFiles(e)) return;
    e.preventDefault();
    setIsDropTarget(true);
  };
  const onDrop = (e) => {
    setIsDropTarget(false);
    if (!hasFiles(e)) return;
    e.preventDefault();
    addFiles(Array.from(e.dataTransfer.files));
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
    <section
      className={`block-x !pb-3 !pt-5 transition-colors ${isDropTarget ? 'bg-ivory' : ''}`}
      aria-label="Write a talk"
      onPaste={onPaste}
      onDragOver={onDragOver}
      onDragLeave={() => setIsDropTarget(false)}
      onDrop={onDrop}
    >
      <div className="flex gap-3 sm:gap-4">
        <Avatar src={user?.profile?.avatar} username={user?.username} size="lg" className="max-sm:!h-10 max-sm:!w-10" />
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
            className="block w-full resize-none bg-transparent py-2 text-xl focus-visible:outline-none"
          />

          {files.length > 0 && (
            <div className={`mt-2 grid gap-2 ${files.length === 1 ? 'grid-cols-1' : 'grid-cols-2'}`}>
              {files.map((f, i) => (
                <div key={f.url} className="relative aspect-video overflow-hidden rounded-card border border-line">
                  <img src={f.url} alt={`Attachment ${i + 1}`} className="h-full w-full object-cover" />
                  <button
                    type="button"
                    onClick={() => removeFile(i)}
                    className="icon-button absolute right-1.5 top-1.5 !h-9 !w-9 !bg-background shadow-raise"
                    aria-label={`Remove attachment ${i + 1}`}
                  >
                    <X size={18} />
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* One line on wide screens. The suggestions leave it once somebody
              writes, and because the line stays, nothing below it moves. */}
          <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-line pt-3">
            {starters.length > 0 && !content && !files.length && (
              <div className="no-scrollbar -my-1 flex gap-2 overflow-x-auto py-1 max-xl:basis-full max-sm:-mr-4 max-sm:basis-[calc(100%+1rem)] max-sm:pr-4" role="group" aria-label="Ways to start">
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
                    aria-label={text.trim().replace(/:$/, '')}
                    className="chip"
                  >
                    {text.trim().replace(/( about| that|:)$/, '')}
                  </button>
                ))}
              </div>
            )}
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={files.length >= MAX_IMAGES || isPosting}
              className="action -ml-2.5 xl:order-first"
              title="Add images, or paste or drop them here"
            >
              <ImagePlus size={20} aria-hidden="true" /> <span className={content || files.length ? '' : 'xl:sr-only'}>Add image</span>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              className="hidden"
              accept={ACCEPTED.join(',')}
              multiple
              onChange={(e) => {
                addFiles(Array.from(e.target.files || []));
                e.target.value = '';
              }}
              aria-label="Attach images"
            />
            <div className="ml-auto flex items-center gap-3">
              {length > 0 && (
                <span className={`tabular text-sm ${length > MAX_TALK_LENGTH - 100 ? 'font-semibold text-text' : 'text-muted'}`}>
                  {MAX_TALK_LENGTH - length}
                  <span className="sr-only"> characters left</span>
                </span>
              )}
              <Button size="sm" className="!px-5" onClick={submit} disabled={!canPost && state === 'idle'} state={state} loadingLabel="Posting" successLabel="Posted" errorLabel="Retry">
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
