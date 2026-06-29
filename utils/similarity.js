/**
 * similarity.js
 *
 * Cosine similarity measures how similar two vectors are by the angle between
 * them — not their magnitude, just their direction.
 *
 * Score of 1.0  = vectors point in the same direction (identical meaning)
 * Score of 0.0  = vectors are perpendicular (unrelated meaning)
 * Score of -1.0 = vectors point in opposite directions (opposite meaning)
 *
 * For semantic search we typically see scores between 0.5 and 1.0.
 * Anything below 0.4 is probably not a useful match.
 *
 * Formula: cos(θ) = (A · B) / (|A| × |B|)
 *   where A · B is the dot product and |A|, |B| are the vector magnitudes.
 */

/**
 * @param {number[]} vecA
 * @param {number[]} vecB
 * @returns {number} - similarity score between -1 and 1
 */
function cosineSimilarity(vecA, vecB) {
  if (vecA.length !== vecB.length) {
    throw new Error(`Vector length mismatch: ${vecA.length} vs ${vecB.length}`);
  }

  let dotProduct = 0;
  let magnitudeA = 0;
  let magnitudeB = 0;

  for (let i = 0; i < vecA.length; i++) {
    dotProduct += vecA[i] * vecB[i];
    magnitudeA += vecA[i] * vecA[i];
    magnitudeB += vecB[i] * vecB[i];
  }

  magnitudeA = Math.sqrt(magnitudeA);
  magnitudeB = Math.sqrt(magnitudeB);

  if (magnitudeA === 0 || magnitudeB === 0) return 0;

  return dotProduct / (magnitudeA * magnitudeB);
}

module.exports = { cosineSimilarity };
