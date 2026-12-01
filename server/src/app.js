// Builds the Express app (middleware + routes). No side effects: server.js starts it.
const express = require('express');
const { corsMiddleware } = require('./config/cors');
const { isConnected } = require('./config/db');
const apiRoutes = require('./routes');
const agent = require('./routes/agent');
const rag = require('./services/rag/retriever');

const app = express();

// Render / Railway sit behind a proxy: needed for correct client IPs in rate limiting.
app.set('trust proxy', 1);

app.use(corsMiddleware);
app.options('*', corsMiddleware);
app.use(express.json());

app.get('/healthz', (req, res) => res.json({ ok: true, db: isConnected(), rag: rag.status(), llm: agent.llmStatus }));
app.use('/uploads', express.static('uploads'));
app.use('/api', apiRoutes);

module.exports = app;
