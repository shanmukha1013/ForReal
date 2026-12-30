import React, { useEffect, useRef, useState } from 'react';
import { FileText, Plus, SendHorizontal, X } from 'lucide-react';
import { fileKind, fileSize } from './chatFormat';
import { PHOTO_TYPES } from './prepareFile';

// What is about to be sent, with a caption, before anything leaves the device.
export const StagedFiles = ({ files, onRemove, onAdd, onCancel, onSend }) => {
  const [active, setActive] = useState(0);
  const [caption, setCaption] = useState('');
  const captionRef = useRef(null);
  const addRef = useRef(null);
  const current = files[Math.min(active, files.length - 1)];
  const isPhoto = current?.meta.type !== 'document';

  useEffect(() => {
    captionRef.current?.focus({ preventScroll: true });
  }, []);

  if (!current) return null;
  return (
    <div
      className="absolute inset-0 z-30 flex animate-fade flex-col bg-tint"
      role="dialog"
      aria-label="Send files"
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.stopPropagation();
          onCancel();
        }
      }}
    >
      <div className="flex items-center gap-2 px-3 py-2.5">
        <button type="button" onClick={onCancel} className="icon-button" aria-label="Don’t send"><X size={22} aria-hidden="true" /></button>
        <p className="min-w-0 flex-1 truncate font-semibold">{isPhoto ? 'Send photo' : current.file.name}</p>
      </div>
      <div className="flex min-h-0 flex-1 items-center justify-center px-6">
        {isPhoto ? (
          <img src={current.url} alt="Preview" className="max-h-full max-w-full rounded-control object-contain shadow-raise" />
        ) : (
          <div className="flex flex-col items-center gap-3 rounded-card bg-background px-12 py-10 text-center shadow-raise">
            <FileText size={56} strokeWidth={1.4} className="text-primary" aria-hidden="true" />
            <p className="max-w-xs font-semibold [overflow-wrap:anywhere]">{current.file.name}</p>
            <p className="text-sm text-muted">{fileKind(current.file.name)}, {fileSize(current.file.size)}</p>
          </div>
        )}
      </div>
      <form
        className="mx-auto w-full max-w-3xl px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3"
        onSubmit={(e) => {
          e.preventDefault();
          onSend(caption.trim());
        }}
      >
        <div className="mb-3 flex items-center justify-center gap-2 overflow-x-auto p-1">
          {files.map((f, i) => (
            <span key={f.url} className="relative shrink-0">
              <button
                type="button"
                onClick={() => setActive(i)}
                aria-label={`Show file ${i + 1}`}
                aria-pressed={current === f}
                className={`flex h-14 w-14 items-center justify-center overflow-hidden rounded-control border-2 bg-background ${current === f ? 'border-primary' : 'border-line'}`}
              >
                {f.meta.type === 'document' ? <FileText size={22} aria-hidden="true" /> : <img src={f.url} alt="" className="h-full w-full object-cover" />}
              </button>
              {files.length > 1 && (
                <button type="button" onClick={() => onRemove(f)} aria-label={`Remove file ${i + 1}`} className="absolute -right-1.5 -top-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-text text-background">
                  <X size={13} strokeWidth={3} aria-hidden="true" />
                </button>
              )}
            </span>
          ))}
          <button type="button" onClick={() => addRef.current.click()} className="flex h-14 w-14 shrink-0 items-center justify-center rounded-control border-2 border-dashed border-line-strong text-primary" aria-label="Add photos">
            <Plus size={22} aria-hidden="true" />
          </button>
          <input ref={addRef} type="file" accept={PHOTO_TYPES.join(',')} multiple hidden onChange={(e) => { onAdd([...e.target.files]); e.target.value = ''; }} aria-label="Add photos" />
        </div>
        <div className="flex items-center gap-2">
          <label htmlFor="file-caption" className="sr-only">Caption</label>
          <input id="file-caption" ref={captionRef} value={caption} onChange={(e) => setCaption(e.target.value)} maxLength={2000} placeholder="Add a caption" autoComplete="off" className="h-12 min-w-0 flex-1 rounded-full border border-line bg-background px-5 focus-visible:outline-none focus:border-sage" />
          <button type="submit" className="relative flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-primary text-background hover:bg-primary-hover" aria-label={files.length > 1 ? `Send ${files.length} files` : 'Send file'}>
            <SendHorizontal size={21} aria-hidden="true" />
            {files.length > 1 && <span className="tabular absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-text px-1 text-xs font-bold">{files.length}</span>}
          </button>
        </div>
      </form>
    </div>
  );
};
