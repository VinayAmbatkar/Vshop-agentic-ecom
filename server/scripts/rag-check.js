// Builds/refreshes the product embedding index and runs sample queries.
// Usage: node scripts/rag-check.js ["your query" ...]
require("dotenv/config");
require("dns").setServers(["8.8.8.8", "1.1.1.1"]);
const mongoose = require("mongoose");
const rag = require("../src/services/rag/retriever");

const DEFAULT_QUERIES = [
  "warm jacket for winter",
  "something for my kitchen",
  "phone with good camera",
  "shoes under 2000",
  "gift for a woman",
  "groceries",
  "laptop",
];

(async () => {
  await mongoose.connect(process.env.CONNECTION_STRING);
  const t0 = Date.now();
  await rag.ensureFresh({ force: true });
  console.log("index:", rag.status(), `${Date.now() - t0}ms\n`);

  const queries = process.argv.slice(2).length ? process.argv.slice(2) : DEFAULT_QUERIES;
  for (const q of queries) {
    const t = Date.now();
    const r = await rag.search({ query: q, limit: 5 });
    console.log(`> ${q}   [${r.mode}, ${Date.now() - t}ms] ${r.summary}`);
    r.products.forEach((p) => console.log(`   ${p.score}  ${p.name.trim()}  (${p.catName}, Rs ${p.price})`));
  }
  await mongoose.disconnect();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
