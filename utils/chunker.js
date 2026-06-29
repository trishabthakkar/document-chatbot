function chunkText(text, chunkSize = 800, overlap = 100) {
  const cleaned = text.replace(/\s+/g, ' ').trim();
  if (cleaned.length === 0) return [];
  if (cleaned.length <= chunkSize) return [{ text: cleaned, index: 0 }];

  const chunks = [];
  let start = 0;
  let index = 0;

  while (start < cleaned.length) {
    const end = Math.min(start + chunkSize, cleaned.length);
    chunks.push({ text: cleaned.slice(start, end), index });
    start += chunkSize - overlap;
    index++;
  }

  return chunks;
}

module.exports = { chunkText };