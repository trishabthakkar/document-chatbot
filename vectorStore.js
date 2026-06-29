const { embedBatch }       = require('./utils/embedder');
const { cosineSimilarity } = require('./utils/similarity');

const store     = [];
const documents = [];

const BATCH_SIZE = 10;

async function addChunks(chunks, filename, documentId) {
  if (!chunks || chunks.length === 0) return;

  console.log(`[vectorStore] Embedding ${chunks.length} chunks in batches of ${BATCH_SIZE}...`);

  for (let i = 0; i < chunks.length; i += BATCH_SIZE) {
    const mem = process.memoryUsage();
    console.log(`[mem] heap used: ${Math.round(mem.heapUsed/1024/1024)}MB / rss: ${Math.round(mem.rss/1024/1024)}MB`);
  
    const batch = chunks.slice(i, i + BATCH_SIZE);
    const texts = batch.map(c => c.text);

    let embeddings;
    try {
      embeddings = await embedBatch(texts, BATCH_SIZE);
    } catch (err) {
      throw new Error(`Embedding failed on batch ${Math.floor(i / BATCH_SIZE) + 1}: ${err.message}`);
    }

    for (let j = 0; j < batch.length; j++) {
      store.push({
        text:       batch[j].text,
        embedding:  embeddings[j],
        filename,
        chunkIndex: batch[j].index,
        documentId,
      });
      embeddings[j] = null;
    }

    embeddings = null;
    console.log(`[vectorStore] Stored ${Math.min(i + BATCH_SIZE, chunks.length)}/${chunks.length}`);
  }

  documents.push({ id: documentId, filename, chunkCount: chunks.length, uploadedAt: new Date().toISOString() });
  console.log(`[vectorStore] Total store size: ${store.length} chunks.`);
}

async function search(queryText, topK = 5, documentId = null) {
  if (store.length === 0) return [];

  const { embed } = require('./utils/embedder');
  const queryEmbedding = await embed(queryText);

  const pool = documentId ? store.filter(i => i.documentId === documentId) : store;

  const scored = pool.map(item => ({
    text:       item.text,
    filename:   item.filename,
    chunkIndex: item.chunkIndex,
    documentId: item.documentId,
    score:      cosineSimilarity(queryEmbedding, item.embedding),
  }));

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, topK);
}

function getDocuments() { return documents; }
function clear() { store.length = 0; documents.length = 0; }

module.exports = { addChunks, search, getDocuments, clear };