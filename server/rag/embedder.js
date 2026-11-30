// Local text embeddings for RAG retrieval.
// Runs a small open model (bge-small-en-v1.5, 384 dims) inside Node through
// transformers.js, so search needs no external API key. The model (~34 MB) is
// downloaded once on first use and cached on disk.

const MODEL_ID = process.env.EMBEDDING_MODEL || "Xenova/bge-small-en-v1.5";

// bge models retrieve better when the *query* (not the document) carries this prefix.
const QUERY_PREFIX = "Represent this sentence for searching relevant passages: ";

let extractorPromise = null;

function getExtractor() {
  if (!extractorPromise) {
    extractorPromise = import("@huggingface/transformers")
      .then(({ pipeline, env }) => {
        if (process.env.EMBEDDING_CACHE_DIR) env.cacheDir = process.env.EMBEDDING_CACHE_DIR;
        return pipeline("feature-extraction", MODEL_ID, { dtype: "q8" });
      })
      .catch((err) => {
        extractorPromise = null; // allow a retry later
        throw err;
      });
  }
  return extractorPromise;
}

async function embed(texts) {
  const extractor = await getExtractor();
  const out = await extractor(texts, { pooling: "cls", normalize: true });
  return out.tolist();
}

const embedDocuments = (texts) => embed(texts);
const embedQuery = async (text) => (await embed([QUERY_PREFIX + text]))[0];

module.exports = { MODEL_ID, embedDocuments, embedQuery, warmup: getExtractor };
