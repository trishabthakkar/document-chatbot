# Document Q&A Assistant
### Week 3 Internship Project — RAG and Search

A full RAG (Retrieval-Augmented Generation) pipeline. Upload any document, ask
questions in plain English, and get AI answers with cited source excerpts.

---

## How to run

### 1. Install dependencies
```bash
npm install
```

### 2. Set up your API key
```bash
cp .env.example .env
```
Open `.env` and replace `sk-your-key-here` with your actual OpenAI API key.
Get one at: https://platform.openai.com/api-keys

### 3. Start the server
```bash
npm run dev        # with auto-restart on file changes (nodemon)
# or
npm start          # plain node
```

### 4. Open the app
Go to http://localhost:3000

---

## How it works (the RAG pipeline)

```
Upload file
    ↓
Extract text (pdf-parse for PDFs, plain read for .txt/.md)
    ↓
Chunk text into ~800-char segments with 100-char overlap
    ↓
Embed every chunk via OpenAI text-embedding-3-small
    ↓
Store vectors in memory (vectorStore.js)
    ↓
User asks a question
    ↓
Embed the question (same model)
    ↓
Find top-5 chunks by cosine similarity
    ↓
Build prompt: system instructions + numbered excerpts + question
    ↓
Call gpt-4o-mini to generate a grounded answer
    ↓
Return { answer, sources } to the frontend
```

---

## Project structure

```
document-qa/
  index.js              — Express server entry point
  vectorStore.js        — In-memory vector store (add, search, list)
  .env                  — Your secrets (not committed to git)
  .env.example          — Template showing what variables are needed
  routes/
    upload.js           — POST /upload  (parse → chunk → embed → store)
    ask.js              — POST /ask     (embed query → retrieve → generate → cite)
    documents.js        — GET /documents (list uploaded docs)
  utils/
    chunker.js          — Splits text into overlapping segments
    embedder.js         — Calls OpenAI embeddings API
    similarity.js       — Cosine similarity calculation
  public/
    index.html          — Frontend (upload + question + answer + citations)
```

---

## API endpoints

| Method | Route | What it does |
|--------|-------|-------------|
| POST | `/upload` | Upload a file — parses, chunks, embeds, stores it |
| POST | `/ask` | Ask a question — returns `{ answer, sources }` |
| GET | `/documents` | List all uploaded documents in this session |
| GET | `/health` | Check the server is running |

### POST /upload
- Body: `multipart/form-data` with a `file` field
- Returns: `{ success, documentId, filename, totalChunks, message }`

### POST /ask
- Body: `{ question: string, documentId?: string, topK?: number }`
- Returns: `{ answer: string, sources: [{ excerptNumber, filename, chunkIndex, text, score, scorePercent }] }`

---

## Key concepts in the code

**Chunking** (`utils/chunker.js`)
Documents are too long to fit in one LLM prompt. We split them into overlapping
segments so each chunk has enough surrounding context to be useful independently.

**Embeddings** (`utils/embedder.js`)
Converts text to a list of ~1536 numbers representing its meaning.
We use the same model (`text-embedding-3-small`) for both chunks and queries —
this is essential, as embeddings only make sense relative to each other.

**Cosine similarity** (`utils/similarity.js`)
Measures how similar two vectors are by the angle between them (not distance).
Score of 1.0 = identical meaning. Score ~0 = unrelated.

**Vector store** (`vectorStore.js`)
Stores all chunk embeddings in memory. On each query, scores every chunk
against the query embedding and returns the top-k highest-scoring chunks.

**Grounded prompting** (`routes/ask.js`)
The system prompt explicitly instructs the LLM to answer ONLY from the provided
excerpts. This prevents hallucination — the LLM can't blend document content
with its training data.

**Citations**
Every response includes the source chunks with filename, chunk index, and
similarity score. Users can expand the "Sources" section to read the raw excerpts.

---

## Upgrading to pgvector (optional)

Currently uses in-memory storage — data is lost on server restart.
To persist embeddings across restarts, replace `vectorStore.js` with
PostgreSQL + the pgvector extension:

```sql
CREATE EXTENSION vector;
CREATE TABLE chunks (
  id SERIAL PRIMARY KEY,
  document_id TEXT,
  filename TEXT,
  chunk_index INTEGER,
  content TEXT,
  embedding vector(1536)
);
```

Then use `<=>` for cosine distance queries:
```sql
SELECT *, 1 - (embedding <=> $1) AS score
FROM chunks
ORDER BY embedding <=> $1
LIMIT 5;
```

---

## Notes

- The app uses **in-memory storage** — uploaded documents are lost when the server restarts.
- Files up to **10MB** are supported.
- Supported file types: **.pdf**, **.txt**, **.md**
- The LLM used is **gpt-4o-mini** (cheap and fast). You can change this in `routes/ask.js`.
