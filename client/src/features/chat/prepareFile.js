const MAX_EDGE = 1600;
const MAX_BYTES = 8 * 1024 * 1024;

export const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
export const DOCUMENT_ACCEPT = '.pdf,.txt,.csv,.zip,.doc,.docx,.xls,.xlsx,.ppt,.pptx';
const DOCUMENT_TYPES = {
  pdf: 'application/pdf',
  txt: 'text/plain',
  csv: 'text/csv',
  zip: 'application/zip',
  doc: 'application/msword',
  xls: 'application/vnd.ms-excel',
  ppt: 'application/vnd.ms-powerpoint',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
};

// Phone photos are several megabytes; a chat needs a fraction of that.
const preparePhoto = async (file) => {
  const picture = await createImageBitmap(file);
  const { width, height } = picture;
  if (file.type === 'image/gif') return { file, meta: { type: 'gif', width, height } };

  const scale = Math.min(1, MAX_EDGE / Math.max(width, height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const context = canvas.getContext('2d');
  context.fillStyle = '#FFFFFF'; // transparent areas turn white, not black
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(picture, 0, 0, canvas.width, canvas.height);
  picture.close?.();
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.82));
  const meta = { type: 'image', width: canvas.width, height: canvas.height };
  if (!blob || (scale === 1 && blob.size >= file.size)) return { file, meta: { type: 'image', width, height } };
  return { file: new File([blob], `${file.name.replace(/\.\w+$/, '') || 'photo'}.jpg`, { type: 'image/jpeg' }), meta };
};

// Returns { file, meta, url } or throws with a sentence for the person.
export const prepareFile = async (original) => {
  let prepared;
  if (PHOTO_TYPES.includes(original.type)) {
    prepared = await preparePhoto(original).catch(() => {
      throw new Error(`${original.name} couldn’t be read as a photo.`);
    });
  } else {
    const type = DOCUMENT_TYPES[original.name.split('.').pop().toLowerCase()];
    if (!type) throw new Error(`${original.name} is a kind of file that can’t be sent here.`);
    prepared = { file: original.type === type ? original : new File([original], original.name, { type }), meta: { type: 'document' } };
  }
  if (prepared.file.size > MAX_BYTES) throw new Error(`${original.name} is larger than 8 MB.`);
  return { ...prepared, url: URL.createObjectURL(prepared.file) };
};
