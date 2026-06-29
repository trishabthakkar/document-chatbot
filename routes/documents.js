/**
 * routes/documents.js
 *
 * GET /documents
 *
 * Returns a list of all documents that have been uploaded and indexed
 * in the current server session.
 */

const express = require('express');
const vectorStore = require('../vectorStore');

const router = express.Router();

router.get('/', (req, res) => {
  res.json({ documents: vectorStore.getDocuments() });
});

module.exports = router;
