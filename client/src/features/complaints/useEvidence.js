import { useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { COMPLAINT_LIMITS } from '@/lib/complaints';
import { prepareEvidence, releaseEvidence } from './prepareEvidence';

const MAX = COMPLAINT_LIMITS.files;

// The files of a complaint, an update or a status change before they are
// sent. Shown and edited by <EvidencePicker>.
export const useEvidence = () => {
  const [files, setFiles] = useState([]);
  const [preparing, setPreparing] = useState(0);
  const [isSensitive, setIsSensitive] = useState(false);
  const room = Math.max(0, MAX - files.length - preparing);
  const hasPhotos = files.some((f) => f.kind === 'photo');

  const held = useRef(files);
  held.current = files;
  useEffect(() => () => releaseEvidence(held.current), []);

  const add = async (picked) => {
    if (picked.length > room) toast.error(`You can attach up to ${MAX} files.`);
    const taken = picked.slice(0, room);
    if (!taken.length) return;
    setPreparing((n) => n + taken.length);
    const results = await Promise.allSettled(taken.map(prepareEvidence));
    setPreparing((n) => n - taken.length);
    results.filter((r) => r.status === 'rejected').forEach((r) => toast.error(r.reason.message));
    setFiles((prev) => [...prev, ...results.filter((r) => r.status === 'fulfilled').map((r) => r.value)]);
  };

  const remove = (file) => {
    releaseEvidence([file]);
    setFiles((prev) => prev.filter((f) => f.id !== file.id));
  };

  const clear = () => {
    releaseEvidence(files);
    setFiles([]);
    setIsSensitive(false);
  };

  // A form that is about to be sent, with the files in it.
  const toFormData = (fields) => {
    const form = new FormData();
    Object.entries(fields).forEach(([name, value]) => {
      if (value !== undefined && value !== '') form.append(name, value);
    });
    files.forEach(({ file }) => form.append('evidence', file, file.name));
    if (isSensitive && hasPhotos) form.append('isSensitive', 'true');
    return form;
  };

  return {
    files,
    hasPhotos,
    hasDocuments: files.some((f) => f.kind === 'document'),
    isSensitive: isSensitive && hasPhotos,
    setIsSensitive,
    isPreparing: preparing > 0,
    room,
    add,
    remove,
    clear,
    toFormData,
  };
};
