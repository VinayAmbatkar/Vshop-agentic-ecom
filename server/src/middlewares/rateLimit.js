const rateLimit = require('express-rate-limit');

const limiter = (limit, msg) => rateLimit({
    windowMs: 60 * 1000,
    limit,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { msg },
});

// Every agent message costs model tokens, so cap it per IP.
const agentLimiter = limiter(15, 'Too many messages. Please wait a minute and try again.');
const searchLimiter = limiter(60, 'Too many searches. Please slow down.');

module.exports = { agentLimiter, searchLimiter };
