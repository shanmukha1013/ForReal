const { httpError } = require('./validators');

/*
 * Checks that an uploaded file is what it claims to be and rebuilds photos
 * from the parts that make up the picture. Camera photos carry the place and
 * time they were taken, the phone's model and sometimes its owner's name. A
 * complaint may be anonymous, so none of that is ever stored, whatever the
 * browser sent.
 */

const unreadable = () => httpError(400, 'One of the photos couldn’t be read. Try saving it again as a JPG or PNG.');

const JPEG_START = Buffer.from([0xff, 0xd8]);
const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

const startsWith = (buffer, bytes, at = 0) => buffer.subarray(at, at + bytes.length).equals(bytes);

const keepsJpegSegment = (marker, body) => {
  if (marker === 0xe0) return startsWith(body, Buffer.from('JFIF\0'));
  if (marker === 0xe2) return startsWith(body, Buffer.from('ICC_PROFILE\0')); // colours
  if (marker === 0xee) return startsWith(body, Buffer.from('Adobe')); // colours
  if (marker >= 0xe1 && marker <= 0xef) return false; // Exif, XMP, IPTC and the rest
  return marker !== 0xfe; // comments
};

const isJpegSize = (marker) => marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker);

const cleanJpeg = (buffer) => {
  const parts = [JPEG_START];
  let size = null;
  let at = 2;
  while (at < buffer.length) {
    if (buffer[at] !== 0xff) throw unreadable();
    const marker = buffer[at + 1];
    if (marker === 0xff) { at += 1; continue; } // padding
    if (marker === 0xd9) { // end of the picture; anything after it is dropped
      parts.push(buffer.subarray(at, at + 2));
      if (!size) throw unreadable();
      return { data: Buffer.concat(parts), ...size };
    }
    const end = at + 2 + buffer.readUInt16BE(at + 2);
    if (end > buffer.length) throw unreadable();
    if (isJpegSize(marker)) size = { width: buffer.readUInt16BE(at + 7), height: buffer.readUInt16BE(at + 5) };
    if (keepsJpegSegment(marker, buffer.subarray(at + 4, end))) parts.push(buffer.subarray(at, end));
    at = end;
    if (marker === 0xda) { // picture data runs until the next real marker
      const from = at;
      while (at < buffer.length - 1 && !(buffer[at] === 0xff && buffer[at + 1] !== 0 && !(buffer[at + 1] >= 0xd0 && buffer[at + 1] <= 0xd7))) at += 1;
      parts.push(buffer.subarray(from, at));
    }
  }
  throw unreadable();
};

const PNG_KEEP = new Set(['IHDR', 'PLTE', 'IDAT', 'IEND', 'tRNS', 'gAMA', 'cHRM', 'sRGB', 'iCCP', 'sBIT', 'bKGD', 'pHYs']);

const cleanPng = (buffer) => {
  const parts = [PNG_SIGNATURE];
  let size = null;
  let at = PNG_SIGNATURE.length;
  while (at + 12 <= buffer.length) {
    const end = at + 12 + buffer.readUInt32BE(at);
    const type = buffer.toString('latin1', at + 4, at + 8);
    if (end > buffer.length) throw unreadable();
    if (type === 'IHDR') size = { width: buffer.readUInt32BE(at + 8), height: buffer.readUInt32BE(at + 12) };
    if (PNG_KEEP.has(type)) parts.push(buffer.subarray(at, end));
    if (type === 'IEND') {
      if (!size) throw unreadable();
      return { data: Buffer.concat(parts), ...size };
    }
    at = end;
  }
  throw unreadable();
};

const WEBP_KEEP = new Set(['VP8 ', 'VP8L', 'VP8X', 'ALPH', 'ANIM', 'ANMF', 'ICCP']);

const webpSize = (type, body) => {
  if (type === 'VP8X') return { width: body.readUIntLE(4, 3) + 1, height: body.readUIntLE(7, 3) + 1 };
  if (type === 'VP8 ') return { width: body.readUInt16LE(6) & 0x3fff, height: body.readUInt16LE(8) & 0x3fff };
  if (type === 'VP8L') {
    const bits = body.readUInt32LE(1);
    return { width: (bits & 0x3fff) + 1, height: ((bits >>> 14) & 0x3fff) + 1 };
  }
  return null;
};

const cleanWebp = (buffer) => {
  const parts = [];
  let size = null;
  let at = 12;
  while (at + 8 <= buffer.length) {
    const type = buffer.toString('latin1', at, at + 4);
    const length = buffer.readUInt32LE(at + 4);
    const end = at + 8 + length;
    if (end > buffer.length) throw unreadable();
    if (WEBP_KEEP.has(type)) {
      const chunk = Buffer.from(buffer.subarray(at, end));
      size = size || webpSize(type, chunk.subarray(8));
      if (type === 'VP8X') chunk[8] &= ~0x0c; // no longer announces Exif or XMP
      parts.push(chunk);
      if (length % 2) parts.push(Buffer.alloc(1));
    }
    at = end + (length % 2);
  }
  if (!size) throw unreadable();
  const body = Buffer.concat(parts);
  const head = Buffer.from('RIFF\0\0\0\0WEBP', 'latin1');
  head.writeUInt32LE(body.length + 4, 4);
  return { data: Buffer.concat([head, body]), ...size };
};

const readPhoto = (buffer) => {
  if (startsWith(buffer, JPEG_START)) return { mime: 'image/jpeg', ...cleanJpeg(buffer) };
  if (startsWith(buffer, PNG_SIGNATURE)) return { mime: 'image/png', ...cleanPng(buffer) };
  if (buffer.toString('latin1', 0, 4) === 'RIFF' && buffer.toString('latin1', 8, 12) === 'WEBP') {
    return { mime: 'image/webp', ...cleanWebp(buffer) };
  }
  return null;
};

// The type comes from the file's own bytes, never from its name or from what
// the request says it is.
const readEvidence = (buffer) => {
  if (buffer.toString('latin1', 0, 5) === '%PDF-') return { kind: 'document', mime: 'application/pdf', data: buffer };
  let photo;
  try {
    photo = readPhoto(buffer);
  } catch (error) {
    throw error.statusCode ? error : unreadable(); // a read past the end means a damaged file
  }
  if (!photo) throw httpError(400, 'Evidence can be a JPG, PNG or WebP photo, or a PDF.');
  if (!photo.width || !photo.height) throw unreadable();
  return { kind: 'photo', ...photo };
};

module.exports = { readEvidence };
