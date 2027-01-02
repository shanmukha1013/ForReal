const multer = require('multer');
const { LIMITS } = require('../config/complaintOptions');
const { httpError } = require('../utils/validators');

const ACCEPTED = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];

// Files stay in memory until utils/evidenceFiles.js has read and cleaned them.
const upload = multer({
  storage: multer.memoryStorage(),
  defParamCharset: 'utf8', // file names in any script
  limits: { fileSize: LIMITS.fileMb * 1024 * 1024, files: LIMITS.files, fields: 20, fieldSize: 32 * 1024 },
  fileFilter: (req, file, cb) => {
    if (ACCEPTED.includes(file.mimetype)) return cb(null, true);
    return cb(httpError(400, 'Evidence can be a JPG, PNG or WebP photo, or a PDF.'));
  },
}).array('evidence', LIMITS.files);

// JSON bodies pass straight through; only multipart requests carry files.
const evidenceUpload = (req, res, next) => upload(req, res, (error) => {
  if (error?.code === 'LIMIT_FILE_SIZE') return next(httpError(413, `Each file can be up to ${LIMITS.fileMb} MB.`));
  if (error?.code === 'LIMIT_FILE_COUNT' || error?.code === 'LIMIT_UNEXPECTED_FILE') {
    return next(httpError(400, `You can attach up to ${LIMITS.files} files.`));
  }
  return next(error);
});

module.exports = { evidenceUpload };
