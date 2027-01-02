import React, { useEffect, useState } from 'react';
import { EyeOff, FileText, Hourglass, ImageOff } from 'lucide-react';
import toast from 'react-hot-toast';
import { Spinner } from '@/components/ui';
import { complaintService } from '@/services/complaintService';
import { plural } from '@/lib/format';
import { resolveMediaUrl } from '@/lib/media';

const sizeOf = (bytes) => (bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`);

// Files that are not public are only given to the author and to moderators, so
// they are fetched with the session and shown from memory.
const usePhotoUrl = (file, isPrivate) => {
  const [loaded, setLoaded] = useState({ url: null, failed: false });
  useEffect(() => {
    if (!isPrivate) return undefined;
    let url = null;
    let cancelled = false;
    complaintService.file(file._id)
      .then((blob) => {
        if (cancelled) return;
        url = URL.createObjectURL(blob);
        setLoaded({ url, failed: false });
      })
      .catch(() => !cancelled && setLoaded({ url: null, failed: true }));
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [file._id, isPrivate]);
  return isPrivate ? loaded : { url: resolveMediaUrl(file.url), failed: false };
};

const STATE_NOTES = {
  pending: { icon: Hourglass, text: 'Waiting for review' },
  rejected: { icon: EyeOff, text: 'Not shown to others' },
};

const StateNote = ({ state, className = '' }) => {
  const note = STATE_NOTES[state];
  if (!note) return null;
  return (
    <span className={`inline-flex h-7 items-center gap-1.5 rounded-chip bg-background px-2 text-xs font-semibold text-text ${className}`}>
      <note.icon size={14} aria-hidden="true" /> {note.text}
    </span>
  );
};

const Photo = ({ file, isPrivate, label, className }) => {
  const { url, failed } = usePhotoUrl(file, isPrivate);
  const [isBroken, setIsBroken] = useState(false);
  const [isCovered, setIsCovered] = useState(file.isSensitive);
  const cannotShow = failed || isBroken;

  return (
    <div className={`relative overflow-hidden bg-tint-strong ${className}`}>
      {cannotShow ? (
        <span className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-sm text-text"><ImageOff size={24} aria-hidden="true" /> This photo didn’t load</span>
      ) : isCovered ? (
        <button type="button" onClick={() => setIsCovered(false)} className="absolute inset-0 flex flex-col items-center justify-center gap-1 bg-ivory px-3 text-center text-sm text-text focus-visible:-outline-offset-4">
          <EyeOff size={22} className="text-primary" aria-hidden="true" />
          <span className="font-semibold">Sensitive photo</span>
          <span>Press to see it</span>
        </button>
      ) : url ? (
        <a href={url} target="_blank" rel="noopener noreferrer" className="absolute inset-0 focus-visible:-outline-offset-4" aria-label={`Open ${label} in a new tab`}>
          <img src={url} alt={label} loading="lazy" decoding="async" className="h-full w-full object-cover" onError={() => setIsBroken(true)} />
        </a>
      ) : (
        <span className="absolute inset-0 flex items-center justify-center"><Spinner size={24} label="Loading photo" /></span>
      )}
      <StateNote state={file.state} className="pointer-events-none absolute bottom-2 left-2 shadow-raise" />
    </div>
  );
};

const Document = ({ file, isPrivate }) => {
  const [isLoading, setIsLoading] = useState(false);
  const details = (
    <>
      <FileText size={22} className="shrink-0 text-primary" aria-hidden="true" />
      <span className="min-w-0 flex-1 text-left">
        <span className="block truncate font-semibold">{file.name}</span>
        <span className="block text-sm text-muted">PDF, {sizeOf(file.size)}{STATE_NOTES[file.state] && <>. <span className="font-semibold text-text">{STATE_NOTES[file.state].text}</span></>}</span>
      </span>
      {isLoading && <Spinner size={18} label="Opening the document" />}
    </>
  );
  const box = 'flex w-full items-center gap-3 rounded-control border border-line px-3.5 py-2.5 transition-colors duration-(--dur-state) hover:border-primary hover:bg-tint';
  if (!isPrivate) {
    return <a href={resolveMediaUrl(file.url) || undefined} target="_blank" rel="noopener noreferrer" className={box}>{details}</a>;
  }

  const download = async () => {
    if (isLoading) return;
    setIsLoading(true);
    try {
      const url = URL.createObjectURL(await complaintService.file(file._id));
      const link = document.createElement('a');
      link.href = url;
      link.download = file.name;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
    } catch (error) {
      toast.error(error.message);
    } finally {
      setIsLoading(false);
    }
  };
  return <button type="button" onClick={download} className={box}>{details}</button>;
};

/*
 * Photos share one frame, documents stand under it. `isPrivate` is for a
 * complaint that was removed: all of its files need the session then.
 * `renderControls` puts what the viewer may do with a file next to it.
 */
export const Evidence = ({ files = [], heldCount = 0, isPrivate = false, renderControls, className = 'mt-4' }) => {
  const needsSession = (file) => (isPrivate || file.state !== 'public') && file.url.startsWith('/api/');
  const photos = files.filter((f) => f.kind === 'photo');
  const documents = files.filter((f) => f.kind === 'document');
  const unseen = heldCount - files.filter((f) => f.state === 'pending').length;
  if (!files.length && unseen <= 0) return null;
  const isSingle = photos.length === 1;
  const controlled = renderControls ? files.map((file, i) => ({ file, label: file.kind === 'photo' ? `Photo ${photos.indexOf(file) + 1}` : file.name, i })).filter(({ file }) => renderControls(file)) : [];

  return (
    <div className={`space-y-2 ${className}`} data-stay>
      {photos.length > 0 && (
        <div className={`grid gap-0.5 overflow-hidden rounded-card border border-line ${isSingle ? 'grid-cols-1' : 'grid-cols-2'}`}>
          {photos.map((file, i) => (
            <Photo
              key={file._id}
              file={file}
              isPrivate={needsSession(file)}
              label={`photo ${i + 1} of ${photos.length}`}
              className={isSingle ? 'aspect-[16/10]' : photos.length === 3 && i === 2 ? 'col-span-2 aspect-[2/1]' : 'aspect-[4/3]'}
            />
          ))}
        </div>
      )}
      {documents.map((file) => <Document key={file._id} file={file} isPrivate={needsSession(file)} />)}
      {unseen > 0 && (
        <p className="flex items-center gap-1.5 text-sm text-muted">
          <Hourglass size={15} className="shrink-0" aria-hidden="true" />
          {plural(unseen, 'file')} {unseen === 1 ? 'is' : 'are'} waiting for a moderator before {unseen === 1 ? 'it is' : 'they are'} shown.
        </p>
      )}
      {controlled.length > 0 && (
        <ul className="space-y-1">
          {controlled.map(({ file, label }) => (
            <li key={file._id} className="flex flex-wrap items-center justify-between gap-x-3 text-sm">
              <span className="min-w-0 truncate text-muted">{label}</span>
              <span className="-mr-2.5 flex">{renderControls(file)}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};
