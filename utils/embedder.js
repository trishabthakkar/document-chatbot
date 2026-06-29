/**
 * embedder.js
 *
 * Converts text into a vector embedding using OpenAI's embedding model.
 *
 * WHY EMBEDDINGS: An embedding is a list of ~1536 numbers that represents the
 * *meaning* of a piece of text. Similar meaning = similar numbers.
 * "Heart attack" and "myocardial infarction" produce very similar vectors
 * even though they share no words — this is what makes semantic search work.
 *
 * WHY THE SAME MODEL FOR CHUNKS AND QUERIES: Embeddings only have consistent
 * meaning relative to each other when produced by the same model. Mixing
 * models gives meaningless similarity scores.
 */
const OpenAI = require('openai');

// Lazy-initialise the client so the module can be imported before .env loads
let _client = null;
function getClient() {
  if (!_client) {
    _client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
  }
  return _client;
}

/**
 * Embed a single piece of text.
 * @param {string} text
 * @returns {Promise<number[]>} - Array of ~1536 floats
 */
async function embed(text) {
  const client = getClient();
  const response = await client.embeddings.create({
    model: 'text-embedding-3-small', // cheap, fast, 1536 dimensions
    input: text.slice(0, 8000),      // safety trim — model max is 8191 tokens
  });
  return response.data[0].embedding;
}

/**
 * Embed multiple texts in sequential batches of BATCH_SIZE.
 *
 * WHY BATCHING: Sending 100+ chunks in one API call returns 100 × 1536 floats
 * all at once (~2.4MB of numbers). Node has to hold the full response in memory
 * while parsing JSON, which can exhaust the heap on large documents.
 * Processing 20 at a time keeps peak memory low and lets GC clean up between calls.
 *
 * @param {string[]} texts
 * @param {number}   batchSize  - chunks per API call (default 20)
 * @returns {Promise<number[][]>}
 */
async function embedBatch(texts, batchSize = 20) {
  const client = getClient();
  const allEmbeddings = [];

  for (let i = 0; i < texts.length; i += batchSize) {
    const batch = texts.slice(i, i + batchSize);
    console.log(`[embedder] Embedding batch ${Math.floor(i / batchSize) + 1}/${Math.ceil(texts.length / batchSize)} (${batch.length} chunks)...`);

    const response = await client.embeddings.create({
      model: 'text-embedding-3-small',
      input: batch.map(t => t.slice(0, 8000)),
    });

    // Push embeddings one at a time — avoids spreading a large array into allEmbeddings
    for (const item of response.data) {
      allEmbeddings.push(item.embedding);
    }

    // Null out the response so the GC can reclaim it before the next batch
    response.data.length = 0;
  }

  return allEmbeddings;
}

module.exports = { embed, embedBatch };
