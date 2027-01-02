import { COMPLAINT_LIMITS } from '@/lib/complaints';
import { redrawPhoto } from '@/lib/photos';

const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const PDF = 'application/pdf';
const MAX_BYTES = COMPLAINT_LIMITS.fileMb * 1024 * 1024;

export const EVIDENCE_ACCEPT = [...PHOTO_TYPES, PDF].join(',');

// Makes a chosen file ready to send, or throws a sentence for the person. A
// photo is always drawn again, which leaves its place, time and name behind.
export const prepareEvidence = async (original) => {
  const id = crypto.randomUUID?.() || `${Date.now()}-${Math.random()}`;
  if (original.type === PDF) {
    if (original.size > MAX_BYTES) throw new Error(`${original.name} is larger than ${COMPLAINT_LIMITS.fileMb} MB.`);
    return { id, file: original, kind: 'document', name: original.name, size: original.size, url: URL.createObjectURL(original) };
  }
  if (!PHOTO_TYPES.includes(original.type)) throw new Error(`${original.name} can’t be added. Use a JPG, PNG or WebP photo, or a PDF.`);

  const { blob, width, height } = await redrawPhoto(original).catch(() => ({}));
  if (!blob) throw new Error(`${original.name} couldn’t be read as a photo.`);
  if (blob.size > MAX_BYTES) throw new Error(`${original.name} is larger than ${COMPLAINT_LIMITS.fileMb} MB.`);
  const file = new File([blob], 'photo.jpg', { type: 'image/jpeg' });
  return { id, file, kind: 'photo', name: 'Photo', size: blob.size, width, height, url: URL.createObjectURL(blob) };
};

export const releaseEvidence = (files) => files.forEach((f) => URL.revokeObjectURL(f.url));
