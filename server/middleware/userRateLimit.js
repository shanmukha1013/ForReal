const rateLimit = require('express-rate-limit');

// Limits what one account can do, on top of the limit per address in app.js.
// Goes after `protect`. Requests that fail validation are not counted, so
// nobody runs out of tries while correcting a form.
const userRateLimit = ({ minutes, limit, message }) => rateLimit({
  windowMs: minutes * 60 * 1000,
  limit,
  keyGenerator: (req) => String(req.user._id),
  skipFailedRequests: true,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { success: false, message },
});

module.exports = { userRateLimit };
