/**
 * routes/ask.js
 *
 * POST /ask
 *
 * Accepts a question, finds the most relevant document chunks, passes them
 * to the LLM as context, and returns the answer with source citations.
 *
 * Flow:
 *   receive question → embed question → retrieve top-k chunks →
 *   build prompt → call LLM → return { answer, sources }
 *
 * Body: { question: string, documentId?: string, topK?: number }
 *
 * Response: { answer: string, sources: Array<{ text, filename, chunkIndex, score }> }
 */

const express = require('express');
const OpenAI = require('openai');
const vectorStore = require('../vectorStore');

const router = express.Router();

// Lazy-initialise OpenAI client
let _openai = null;
function getOpenAI() {
  if (!_openai) _openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
  return _openai;
}

router.post('/', async (req, res) => {
  try {
    const { question, documentId, topK = 5 } = req.body;

    if (!question || question.trim().length === 0) {
      return res.status(400).json({ error: 'Please provide a question.' });
    }

    console.log(`[ask] Question: "${question.slice(0, 80)}..."`);

    // ── Step 1: Retrieve the most relevant chunks ────────────────────────────
    // vectorStore.search() embeds the question internally and finds the
    // top-k chunks by cosine similarity
    const relevantChunks = await vectorStore.search(question, topK, documentId || null);

    if (relevantChunks.length === 0) {
      return res.json({
        answer: 'No documents have been uploaded yet. Please upload a document first.',
        sources: [],
      });
    }

    // Filter out very low-relevance chunks (score < 0.3) — these are noise
    const goodChunks = relevantChunks.filter(c => c.score > 0.3);

    if (goodChunks.length === 0) {
      return res.json({
        answer: "I couldn't find anything relevant to your question in the uploaded documents. Try rephrasing or ask about something in the document.",
        sources: [],
      });
    }

    console.log(`[ask] Retrieved ${goodChunks.length} relevant chunks (top score: ${goodChunks[0].score.toFixed(3)})`);

    // ── Step 2: Build the prompt ─────────────────────────────────────────────
    //
    // The system prompt is the core of RAG grounding.
    // We explicitly instruct the model to:
    //   1. Only use the provided excerpts (prevents hallucination)
    //   2. Say "I don't know" if the answer isn't there (honest fallback)
    //   3. Reference which excerpt number supports each claim
    //
    const systemPrompt = `You are a precise document assistant. Your job is to answer questions using ONLY the document excerpts provided below.

Rules:
- Answer only from the provided excerpts. Do not use outside knowledge.
- If the answer is not in the excerpts, say exactly: "I don't know — this information isn't in the provided document."
- When possible, reference which excerpt supports your answer (e.g. "According to excerpt 2...").
- Be concise and factual. No filler or padding.
- If multiple excerpts are relevant, synthesise them into one clear answer.`;

    // Format the retrieved chunks as numbered excerpts in the user message
    const excerptBlock = goodChunks
      .map((chunk, i) =>
        `[Excerpt ${i + 1} — from "${chunk.filename}", chunk ${chunk.chunkIndex + 1}]\n${chunk.text}`
      )
      .join('\n\n---\n\n');

    const userMessage = `Here are the relevant excerpts from the document:\n\n${excerptBlock}\n\n---\n\nQuestion: ${question}`;

    // ── Step 3: Call the LLM ─────────────────────────────────────────────────
    const openai = getOpenAI();

    const completion = await openai.chat.completions.create({
      model: 'gpt-4o-mini',          // fast + cheap, good for RAG answer generation
      temperature: 0.1,               // low temperature = more factual, less creative
      max_tokens: 800,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userMessage },
      ],
    });

    const answer = completion.choices[0].message.content.trim();
    console.log(`[ask] Generated answer (${answer.length} chars).`);

    // ── Step 4: Return answer + sources ─────────────────────────────────────
    //
    // We return the source chunks alongside the answer so the user can:
    //   1. Verify the answer is grounded in the document
    //   2. Read the full context if they want more detail
    //
    res.json({
      answer,
      sources: goodChunks.map((chunk, i) => ({
        excerptNumber: i + 1,
        filename: chunk.filename,
        chunkIndex: chunk.chunkIndex,
        text: chunk.text,
        score: chunk.score,
        scorePercent: Math.round(chunk.score * 100),
      })),
    });

  } catch (err) {
    console.error('[ask] Error:', err.message);

    if (err.message.includes('API key') || err.status === 401) {
      return res.status(500).json({ error: 'OpenAI API key is missing or invalid. Check your .env file.' });
    }
    if (err.status === 429) {
      return res.status(429).json({ error: 'OpenAI rate limit hit. Wait a moment and try again.' });
    }

    res.status(500).json({ error: `Failed to generate answer: ${err.message}` });
  }
});

module.exports = router;
