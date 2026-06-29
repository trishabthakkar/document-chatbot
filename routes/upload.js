const express  = require('express');
const multer   = require('multer');
const path     = require('path');
const fs       = require('fs');
const os       = require('os');
const crypto   = require('crypto');
const { execSync } = require('child_process');
const { chunkText }   = require('../utils/chunker');
const vectorStore     = require('../vectorStore');

const router = express.Router();

const upload = multer({
  storage: multer.diskStorage({
    destination: os.tmpdir(),
    filename: (req, file, cb) => cb(null, `docqa-${Date.now()}${path.extname(file.originalname)}`),
  }),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const allowed = ['.pdf', '.txt', '.md'];
    const ext = path.extname(file.originalname).toLowerCase();
    allowed.includes(ext) ? cb(null, true) : cb(new Error(`Unsupported file type: ${ext}`));
  },
});

router.post('/', upload.single('file'), async (req, res) => {
  const tmpPath = req.file ? req.file.path : null;
  const txtPath = tmpPath ? tmpPath + '.txt' : null;

  try {
    if (!req.file) return res.status(400).json({ error: 'No file uploaded.' });

    const { originalname } = req.file;
    const ext = path.extname(originalname).toLowerCase();

    console.log(`[upload] Processing "${originalname}" (${(req.file.size / 1024).toFixed(1)} KB)`);

    let rawText = '';

    if (ext === '.pdf') {
      // pdftotext is a tiny C binary — extracts text using ~5MB of memory
      // '-' as the output arg means write to stdout, but we use a tmp file
      // to avoid buffering the whole output in Node
      execSync(`pdftotext "${tmpPath}" "${txtPath}"`, { timeout: 30000 });
      rawText = fs.readFileSync(txtPath, 'utf-8');
      fs.unlinkSync(txtPath);
      console.log(`[upload] Extracted ${rawText.length} chars via pdftotext.`);
    } else {
      rawText = fs.readFileSync(tmpPath, 'utf-8');
    }

    // Delete the uploaded file — no longer needed
    fs.unlinkSync(tmpPath);

    if (!rawText || rawText.trim().length < 50) {
      return res.status(400).json({ error: 'Could not extract enough text. Try a different document.' });
    }

    const chunks = chunkText(rawText, 800, 100);
    console.log(`[upload] Created ${chunks.length} chunks.`);
    rawText = null;

    const documentId = crypto.randomUUID();
    await vectorStore.addChunks(chunks, originalname, documentId);

    res.json({
      success: true,
      documentId,
      filename: originalname,
      totalChunks: chunks.length,
      message: `"${originalname}" indexed — ${chunks.length} chunks ready.`,
    });

  } catch (err) {
    console.error('[upload] Error:', err.message);
    if (tmpPath && fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
    if (txtPath && fs.existsSync(txtPath)) fs.unlinkSync(txtPath);

    if (err.message.includes('API key') || err.status === 401)
      return res.status(500).json({ error: 'OpenAI API key missing or invalid. Check your .env file.' });
    if (err.message.includes('Unsupported file type'))
      return res.status(400).json({ error: err.message });
    if (err.message.includes('pdftotext'))
      return res.status(500).json({ error: 'PDF extraction failed. Make sure poppler-utils is installed.' });

    res.status(500).json({ error: `Upload failed: ${err.message}` });
  }
});

module.exports = router;