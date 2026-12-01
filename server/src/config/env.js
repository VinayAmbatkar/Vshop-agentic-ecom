// Load .env once, before anything reads process.env.
require('dotenv/config');

module.exports = {
    port: process.env.PORT || 4000,
    mongoUri: process.env.CONNECTION_STRING,
    corsOrigins: (process.env.CORS_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean),
};
