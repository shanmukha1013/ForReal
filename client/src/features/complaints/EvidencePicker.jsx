import React, { useRef, useState } from 'react';
import { FileText, ImagePlus, X } from 'lucide-react';
import { Spinner } from '@/components/ui';
import { COMPLAINT_LIMITS } from '@/lib/complaints';
import { EVIDENCE_ACCEPT } from './prepareEvidence';

const hasFiles = (e) => Array.from(e.dataTransfer?.types || []).includes('Files');

const RemoveButton = ({ label, onClick, className = '' }) => (
  <button type="button" onClick={onClick} className={`icon-button !h-9 !w-9 ${className}`} aria-label={`Remove ${label}`}>
    <X size={18} aria-hidden="true" />
  </button>
);

/*
 * Photos and PDFs, chosen or dropped, shown before they are sent, and
 * removable. `evidence` comes from useEvidence. For a moderator it leaves out
 * what only concerns files that a moderator will check.
 */
export const EvidencePicker = ({ evidence, isReviewer = false }) => {
  const { files, room, isPreparing, hasPhotos, hasDocuments } = evidence;
  const inputRef = useRef(null);
  const [isDropTarget, setIsDropTarget] = useState(false);

  return (
    <fieldset
      onDragOver={(e) => {
        if (!hasFiles(e)) return;
        e.preventDefault();
        setIsDropTarget(true);
      }}
      onDragLeave={() => setIsDropTarget(false)}
      onDrop={(e) => {
        setIsDropTarget(false);
        if (!hasFiles(e)) return;
        e.preventDefault();
        evidence.add(Array.from(e.dataTransfer.files));
      }}
    >
      <legend className="text-sm font-semibold">Evidence <span className="font-normal text-muted">(optional)</span></legend>

      {files.length > 0 && (
        <ul className="mt-2 grid grid-cols-2 gap-2">
          {files.map((file, i) => (file.kind === 'photo' ? (
            <li key={file.id} className="relative aspect-[16/10] overflow-hidden rounded-control border border-line">
              <img src={file.url} alt={`Attachment ${i + 1}`} className="h-full w-full object-cover" />
              <RemoveButton label={`attachment ${i + 1}`} onClick={() => evidence.remove(file)} className="absolute right-1.5 top-1.5 !bg-background shadow-raise" />
            </li>
          ) : (
            <li key={file.id} className="col-span-2 flex items-center gap-3 rounded-control border border-line py-1.5 pl-3.5 pr-1.5">
              <FileText size={20} className="shrink-0 text-primary" aria-hidden="true" />
              <span className="min-w-0 flex-1 truncate font-medium">{file.name}</span>
              <RemoveButton label={file.name} onClick={() => evidence.remove(file)} />
            </li>
          )))}
        </ul>
      )}

      {(room > 0 || isPreparing) && (
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={room === 0}
          className={`mt-2 flex h-13 w-full items-center justify-center gap-2 rounded-control border border-dashed px-4 font-semibold text-primary transition-colors duration-(--dur-state) hover:border-primary hover:bg-tint ${isDropTarget ? 'border-primary bg-ivory' : 'border-line-strong'}`}
        >
          {isPreparing ? <Spinner size={20} label="Preparing your files" /> : <ImagePlus size={20} aria-hidden="true" />}
          {files.length ? 'Add another' : 'Add photos or a PDF'}
        </button>
      )}
      <input
        ref={inputRef}
        type="file"
        className="hidden"
        accept={EVIDENCE_ACCEPT}
        multiple
        onChange={(e) => {
          evidence.add(Array.from(e.target.files || []));
          e.target.value = '';
        }}
        aria-label="Attach evidence"
      />
      <p className="mt-1.5 text-sm text-muted">
        Up to {COMPLAINT_LIMITS.files} files of {COMPLAINT_LIMITS.fileMb} MB. Photos lose their location and camera details before they leave your device.
        {hasDocuments && !isReviewer && ' A moderator checks PDFs before anybody else can open them.'}
      </p>

      {hasPhotos && !isReviewer && (
        <label className="mt-3 flex cursor-pointer items-start gap-3">
          <input type="checkbox" className="mt-0.5" checked={evidence.isSensitive} onChange={(e) => evidence.setIsSensitive(e.target.checked)} />
          <span>
            <span className="block font-semibold">My photos show something sensitive</span>
            <span className="block text-sm text-muted">Injuries, faces, number plates or personal papers. A moderator looks at them before anybody else can.</span>
          </span>
        </label>
      )}
    </fieldset>
  );
};
