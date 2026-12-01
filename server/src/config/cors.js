const cors = require('cors');
const { corsOrigins } = require('./env');

// CORS_ORIGINS="https://vshop.vercel.app,https://other.vercel.app" in production.
// Left unset (local dev), every origin is allowed.
const corsOptions = corsOrigins.length ? { origin: corsOrigins } : {};

module.exports = { corsMiddleware: cors(corsOptions), corsOptions };
