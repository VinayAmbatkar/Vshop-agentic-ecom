// Entry point: connect to MongoDB, start HTTP server, then warm up background services.
const { port } = require('./config/env');
const { connectDB } = require('./config/db');
const app = require('./app');
const agent = require('./routes/agent');
const rag = require('./services/rag/retriever');

async function start() {
    try {
        await connectDB();
        console.log('Database Connection is ready...');
    } catch (err) {
        console.log(err);
        return;
    }

    app.listen(port, () => console.log(`server is running http://localhost:${port}`));

    // Build the product embedding index in the background (first run downloads the model).
    // Started a few seconds after boot so the first page loads aren't queued behind it.
    setTimeout(() => {
        rag.ensureFresh({ force: true }).then(() => console.log('rag: index ready', rag.status()));
    }, 5000);

    // Check the chat model once so a bad key or retired model is obvious in the logs.
    agent.checkLLM();
}

start();
