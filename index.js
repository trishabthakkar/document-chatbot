/**
 * index.js — Server entry point
 *
 * Starts the Express server, wires up all routes, and serves the frontend.
 *
 * To run:
 *   1. cp .env.example .env
 *   2. Add your OPENAI_API_KEY to .env
 *   3. npm install
 *   4. npm run dev   (or node index.js)
 *   5. Open http://localhost:3000
 */

require('dotenv').config();

const express = require('express');
const path = require('path');

const uploadRoute = require('./routes/upload');
const askRoute = require('./routes/ask');
const documentsRoute = require('./routes/documents');

const app = express();
const PORT = process.env.PORT || 3000;

// ── Middleware ───────────────────────────────────────────────────────────────

// Parse JSON request bodies
app.use(express.json());

// Serve the frontend (public/index.html + any static assets)
app.use(express.static(path.join(__dirname, 'public')));

// ── Routes ───────────────────────────────────────────────────────────────────

app.use('/upload', uploadRoute);
app.use('/ask', askRoute);
app.use('/documents', documentsRoute);

// Health check — useful for confirming the server is running
app.get('/health', (req, res) => {
  res.json({ status: 'ok', message: 'Document Q&A Assistant is running.' });
});

// ── Start ────────────────────────────────────────────────────────────────────

app.listen(PORT, () => {
  console.log(`\n🚀 Document Q&A Assistant running at http://localhost:${PORT}`);
  console.log(`   Upload a document and start asking questions!\n`);

  if (!process.env.OPENAI_API_KEY || process.env.OPENAI_API_KEY.startsWith('sk-your')) {
    console.warn('⚠️  OPENAI_API_KEY is not set. Add it to your .env file before uploading documents.\n');
  }
});
