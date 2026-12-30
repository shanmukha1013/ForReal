const multer = require('multer');
const { httpError } = require('../utils/validators');

// What can be attached in a private chat, and which kind of message it makes.
// Anything a browser could execute (HTML, SVG, scripts) is left out on purpose.
const CHAT_TYPES = {
  'image/jpeg': 'image',
  'image/png': 'image',
  'image/webp': 'image',
  'image/gif': 'gif',
  'audio/webm': 'voice',
  'audio/ogg': 'voice',
  'audio/mp4': 'voice',
  'audio/mpeg': 'voice',
  'application/pdf': 'document',
  'text/plain': 'document',
  'text/csv': 'document',
  'application/zip': 'document',
  'application/x-zip-compressed': 'document',
  'application/msword': 'document',
  'application/vnd.ms-excel': 'document',
  'application/vnd.ms-powerpoint': 'document',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'document',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'document',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation': 'document',
};

const MAX_CHAT_FILE_MB = 8;
// Recorders report the codec too, e.g. "audio/webm;codecs=opus".
const baseMime = (mime = '') => mime.split(';')[0].trim().toLowerCase();
const messageTypeOf = (mime) => CHAT_TYPES[baseMime(mime)] || null;

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_CHAT_FILE_MB * 1024 * 1024, files: 1, fields: 20 },
  fileFilter: (req, file, cb) => {
    if (messageTypeOf(file.mimetype)) return cb(null, true);
    return cb(httpError(400, 'That kind of file can’t be sent. Try a photo, a voice note, a PDF or an Office document.'));
  },
}).single('file');

// JSON bodies pass straight through; only multipart requests carry a file.
const chatUpload = (req, res, next) => upload(req, res, (error) => {
  if (error?.code === 'LIMIT_FILE_SIZE') return next(httpError(413, `Files are limited to ${MAX_CHAT_FILE_MB} MB.`));
  return next(error);
});

module.exports = { chatUpload, messageTypeOf, baseMime };
