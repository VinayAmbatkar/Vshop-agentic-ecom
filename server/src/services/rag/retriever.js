// Hybrid product retriever (the "R" in RAG).
//
//   query ──► parseQuery ──► { text, maxPrice, minPrice, minRating, sort }
//                                │
//            ┌───────────────────┴───────────────────┐
//     semantic score                           keyword score
//  (cosine of bge embeddings)          (token overlap on name/brand/category)
//            └───────────────────┬───────────────────┘
//                     blended score + filters ──► ranked products
//
// Vectors live in a `product_embeddings` collection (one per product, keyed
// by product id, skipped when the product text hash is unchanged) and are held
// in memory for search. That is plenty for catalogues up to ~10k products;
// beyond that, move the vectors to an Atlas Vector Search index.

const crypto = require("crypto");
const mongoose = require("mongoose");
const { Product } = require("../../models/products");
const embedder = require("./embedder");

const COLLECTION = "product_embeddings";
const RESYNC_MS = 5 * 60 * 1000;
const EMBED_BATCH = 8;
const W_SEMANTIC = 0.75;
const W_KEYWORD = 0.25;
// A product with no keyword hit must be within SEM_GAP of the best semantic
// match and at least SEM_LIFT above the catalogue median to count.
const SEM_GAP = 0.05;
const SEM_LIFT = 0.04;
// With no keyword hit anywhere, meaning alone is only trusted when the best
// match clearly stands out from the catalogue. Measured on bge-small: real
// matches clear the median by 0.15-0.35 ("phone" 0.24, "something for my kid"
// 0.15), while a product the shop doesn't carry ("toys") tops out near 0.11.
const SEM_CONFIDENT = 0.14;

const STOPWORDS = new Set(
  ("a an and are as at be best buy by can cheap cheapest do for from get give good great i im in is it " +
    "looking me my need of on or please product products rated show some something that the this " +
    "to top under want what which with you your below above over less more than upto rs inr price " +
    "find search help suggest recommend items item stuff there have has got any all show us")
    .split(" ")
);

// Shopper words that the catalogue tends to say differently (all stemmed).
const SYNONYMS = {
  perfume: ["fragrance", "eau", "cologne"],
  scent: ["fragrance", "eau"],
  cologne: ["fragrance", "eau"],
  mobile: ["phone", "smartphone"],
  cellphone: ["phone", "smartphone"],
  notebook: ["laptop"],
  sneaker: ["shoe", "trainer"],
  tee: ["shirt", "tshirt"],
  tshirt: ["shirt", "tee"],
  specs: ["glass", "sunglass"],
  shade: ["sunglass", "glass"],
  purse: ["bag", "handbag"],
  earphone: ["airpod", "earbud", "headphone"],
  headphone: ["airpod", "earbud", "earphone"],
  makeup: ["mascara", "lipstick", "eyeshadow"],
};

let store = []; // [{ id, card, text, tokens, vec }]
let lastSync = 0;
let syncing = null;
let semanticReady = false;

// ---------- text helpers ----------

const tokenize = (s) =>
  String(s || "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length > 1);

const stem = (w) => w.replace(/(ies)$/, "y").replace(/(es|s)$/, "");

const productText = (p) =>
  [
    p.name,
    p.brand && `by ${p.brand}`,
    `Category: ${[p.catName, p.subCatName || p.subCat].filter(Boolean).join(" > ")}`,
    p.description,
    p.size?.filter(Boolean).length && `Sizes: ${p.size.filter(Boolean).join(", ")}`,
    p.productRam?.filter(Boolean).length && `RAM: ${p.productRam.filter(Boolean).join(", ")}`,
    p.productWeight?.filter(Boolean).length && `Weight: ${p.productWeight.filter(Boolean).join(", ")}`,
  ]
    .filter(Boolean)
    .join(". ")
    .slice(0, 2000);

const hashOf = (s) => crypto.createHash("sha1").update(embedder.MODEL_ID + "\n" + s).digest("hex");

const toCard = (p) => ({
  id: p._id.toString(),
  name: p.name,
  brand: p.brand,
  catName: p.catName,
  subCatName: p.subCatName || p.subCat || "",
  price: p.price,
  oldPrice: p.oldPrice,
  discount: p.discount,
  rating: p.rating,
  countInStock: p.countInStock,
  image: p.images?.[0] || "",
});

const dot = (a, b) => {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i] * b[i];
  return s;
};

// ---------- index sync ----------

async function sync() {
  const products = await Product.find({}).lean();
  const col = mongoose.connection.db.collection(COLLECTION);
  const saved = new Map(
    (await col.find({}, { projection: { hash: 1, vector: 1 } }).toArray()).map((d) => [d._id, d])
  );

  const rows = products.map((p) => {
    const text = productText(p);
    const id = p._id.toString();
    const hash = hashOf(text);
    const prev = saved.get(id);
    return {
      id,
      card: toCard(p),
      text,
      tokens: new Set(tokenize([p.name, p.brand, p.catName, p.subCatName || p.subCat].join(" ")).map(stem)),
      // Description words count as half a keyword hit ("perfume" in a fragrance's description).
      descTokens: new Set(tokenize(p.description).filter((w) => !STOPWORDS.has(w)).map(stem)),
      hash,
      vec: prev && prev.hash === hash ? prev.vector : null,
    };
  });

  const stale = rows.filter((r) => !r.vec);
  if (stale.length) {
    try {
      // Embed in small batches and yield between them: the model runs on the
      // main thread, and one big batch would stall every other request (the
      // home page took 25s to load while the catalogue was being embedded).
      const vectors = [];
      for (let i = 0; i < stale.length; i += EMBED_BATCH) {
        vectors.push(...(await embedder.embedDocuments(stale.slice(i, i + EMBED_BATCH).map((r) => r.text))));
        await new Promise((r) => setImmediate(r));
      }
      stale.forEach((r, i) => (r.vec = vectors[i]));
      await col.bulkWrite(
        stale.map((r) => ({
          replaceOne: {
            filter: { _id: r.id },
            replacement: { _id: r.id, hash: r.hash, model: embedder.MODEL_ID, vector: r.vec, updatedAt: new Date() },
            upsert: true,
          },
        }))
      );
      console.log(`rag: embedded ${stale.length} product(s)`);
    } catch (err) {
      console.error("rag: embedding failed, search falls back to keywords:", err.message);
    }
  }

  // Drop vectors of deleted products.
  const live = new Set(rows.map((r) => r.id));
  const orphans = [...saved.keys()].filter((id) => !live.has(id));
  if (orphans.length) await col.deleteMany({ _id: { $in: orphans } });

  store = rows;
  semanticReady = rows.length > 0 && rows.every((r) => r.vec);
  lastSync = Date.now();
}

function ensureFresh({ force = false } = {}) {
  if (syncing) return syncing;
  if (!force && store.length && Date.now() - lastSync < RESYNC_MS) return Promise.resolve();
  syncing = sync()
    .catch((err) => console.error("rag: sync failed:", err.message))
    .finally(() => (syncing = null));
  return syncing;
}

// Called by the product routes after a create, update or delete.
let refreshTimer = null;
function scheduleRefresh() {
  clearTimeout(refreshTimer);
  refreshTimer = setTimeout(() => ensureFresh({ force: true }), 500);
}

// ---------- query understanding ----------

const num = (s) => Number(String(s).replace(/[,\s]/g, "").replace(/k$/i, "000"));

function parseQuery(raw) {
  let text = String(raw || "").slice(0, 300);
  const out = { raw: text };
  const take = (re, fn) => {
    const m = text.match(re);
    if (m) {
      fn(m);
      text = text.replace(m[0], " ");
    }
  };
  const amt = "(?:rs\\.?|inr|₹)?\\s*(\\d[\\d,]*k?)";

  take(new RegExp(`between\\s+${amt}\\s+(?:and|to|-)\\s+${amt}`, "i"), (m) => {
    out.minPrice = num(m[1]);
    out.maxPrice = num(m[2]);
  });
  take(new RegExp(`${amt}\\s*(?:to|-)\\s*${amt}`, "i"), (m) => {
    out.minPrice = num(m[1]);
    out.maxPrice = num(m[2]);
  });
  take(new RegExp(`(?:under|below|less than|within|upto|up to|max|<)\\s*${amt}`, "i"), (m) => (out.maxPrice = num(m[1])));
  take(new RegExp(`(?:over|above|more than|min|>)\\s*${amt}`, "i"), (m) => (out.minPrice = num(m[1])));
  take(/(\d(?:\.\d)?)\s*(?:\+|plus)?\s*(?:stars?|rated|rating)(?:\s*(?:and|&)\s*(?:above|up))?/i, (m) => (out.minRating = Number(m[1])));
  take(/\b(cheapest|lowest price|low to high)\b/i, () => (out.sort = "price_asc"));
  take(/\b(most expensive|premium|high to low)\b/i, () => (out.sort = "price_desc"));
  take(/\b(best rated|top rated|highest rated)\b/i, () => (out.sort = "rating"));
  take(/\bin stock\b/i, () => (out.inStock = true));
  take(/\b(best deals?|deals?|offers?|discounts?|discounted|on sale|sale)\b/i, () => (out.sort = out.sort || "discount"));

  out.text = text.replace(/\s+/g, " ").trim();
  if (out.minPrice > out.maxPrice) [out.minPrice, out.maxPrice] = [out.maxPrice, out.minPrice];
  return out;
}

function describe(parsed, count) {
  const parts = [];
  const words = tokenize(parsed.text).filter((w) => !STOPWORDS.has(w)).join(" ");
  if (words) parts.push(`"${words}"`);
  if (parsed.minPrice && parsed.maxPrice) parts.push(`Rs ${parsed.minPrice}–${parsed.maxPrice}`);
  else if (parsed.maxPrice) parts.push(`under Rs ${parsed.maxPrice}`);
  else if (parsed.minPrice) parts.push(`over Rs ${parsed.minPrice}`);
  if (parsed.minRating) parts.push(`${parsed.minRating}★ and up`);
  if (parsed.inStock) parts.push("in stock");
  const sort = { price_asc: "cheapest first", price_desc: "priciest first", rating: "best rated first", discount: "biggest discount first" }[parsed.sort];
  return `${count} result${count === 1 ? "" : "s"} for ${parts.join(" · ") || "everything"}${sort ? `, ${sort}` : ""}`;
}

// ---------- search ----------

function passesFilters(card, f) {
  if (typeof f.maxPrice === "number" && card.price > f.maxPrice) return false;
  if (typeof f.minPrice === "number" && card.price < f.minPrice) return false;
  if (typeof f.minRating === "number" && (card.rating || 0) < f.minRating) return false;
  if (f.inStock && card.countInStock < 1) return false;
  if (f.excludeId && card.id === f.excludeId) return false;
  return true;
}

function sortResults(results, sort) {
  if (sort === "price_asc") results.sort((a, b) => a.card.price - b.card.price);
  else if (sort === "price_desc") results.sort((a, b) => b.card.price - a.card.price);
  else if (sort === "rating") results.sort((a, b) => (b.card.rating || 0) - (a.card.rating || 0));
  else if (sort === "discount") results.sort((a, b) => (b.card.discount || 0) - (a.card.discount || 0));
  return results;
}

/**
 * Hybrid search over the catalogue.
 * @param {object} opts { query, maxPrice, minPrice, minRating, inStock, sort, limit }
 *   Explicit filters override anything parsed out of the query text.
 * @returns {{ products: object[], parsed: object, summary: string, mode: "hybrid"|"keyword" }}
 */
async function search(opts = {}) {
  await ensureFresh();
  const parsed = { ...parseQuery(opts.query) };
  for (const k of ["maxPrice", "minPrice", "minRating", "inStock", "sort"]) {
    if (opts[k] !== undefined && opts[k] !== null && opts[k] !== "") parsed[k] = opts[k];
  }
  const limit = Math.min(Math.max(parseInt(opts.limit, 10) || 12, 1), 50);

  const qTokens = tokenize(parsed.text).filter((w) => !STOPWORDS.has(w)).map(stem);
  const useSemantic = semanticReady && parsed.text;
  let qVec = null;
  if (useSemantic) {
    try {
      qVec = await embedder.embedQuery(parsed.text);
    } catch (err) {
      console.error("rag: query embedding failed:", err.message);
    }
  }

  // Score every product first: the semantic cutoff is relative to the whole
  // catalogue, because small embedding models squeeze cosine scores into a
  // narrow band (e.g. median 0.47, best match 0.60) where a fixed threshold fails.
  const scored = store.map((row) => {
    let kw = 0;
    if (qTokens.length) {
      let hits = 0;
      for (const t of qTokens) {
        const alts = SYNONYMS[t] || [];
        if (alts.some((a) => row.tokens.has(a))) hits += 1;
        else if (row.tokens.has(t) || [...row.tokens].some((pt) => pt.length > 3 && t.length > 3 && (pt.startsWith(t) || t.startsWith(pt)))) hits += 1;
        else if (t.length > 3 && (row.descTokens.has(t) || alts.some((a) => row.descTokens.has(a)))) hits += 0.5;
      }
      kw = hits / qTokens.length;
    }
    const sem = qVec && row.vec ? dot(qVec, row.vec) : 0;
    return { row, kw, sem };
  });

  let cutoff = Infinity;
  let median = -Infinity;
  if (qVec && scored.length) {
    const sems = scored.map((s) => s.sem).sort((a, b) => a - b);
    median = sems[Math.floor(sems.length / 2)];
    const top = sems[sems.length - 1];
    const anyKeyword = scored.some((s) => s.kw > 0);
    // Nothing in the shop uses the shopper's words and nothing stands out by
    // meaning either: say so rather than list the least-bad guesses.
    cutoff = !anyKeyword && top - median < SEM_CONFIDENT ? Infinity : Math.max(top - SEM_GAP, median + SEM_LIFT);
  }

  const textless = !parsed.text || !qTokens.length;
  let results = [];
  for (const { row, kw, sem } of scored) {
    if (!passesFilters(row.card, parsed)) continue;
    // No text at all (e.g. "under 2000"): every product that passes the filters is a match.
    if (textless) {
      results.push({ card: row.card, score: sem || (row.card.rating || 0) / 5 });
      continue;
    }
    if (kw === 0 && sem < cutoff) continue;
    // A stray word overlap ("bottle" in an unrelated description) isn't a match
    // when the product's meaning is below the catalogue's middle.
    if (kw > 0 && kw < 1 && qVec && sem < median) continue;
    results.push({ card: row.card, score: qVec ? W_SEMANTIC * sem + W_KEYWORD * kw : kw });
  }

  results.sort((a, b) => b.score - a.score);
  // Don't pad a strong match with much weaker ones ("iphone" shouldn't also list the fruit).
  if (!textless && results.length) {
    const best = results[0].score;
    results = results.filter((r) => r.score >= best - 0.2);
  }
  sortResults(results, parsed.sort);
  results = results.slice(0, limit);

  return {
    products: results.map((r) => ({ ...r.card, score: Number(r.score.toFixed(3)) })),
    parsed,
    summary: describe(parsed, results.length),
    mode: qVec ? "hybrid" : "keyword",
  };
}

/** Products most similar to `productId`, optionally cheaper than it. */
async function findSimilar(productId, { cheaper = false, limit = 6 } = {}) {
  await ensureFresh();
  const base = store.find((r) => r.id === productId);
  if (!base) return null;
  const n = Math.min(Math.max(parseInt(limit, 10) || 6, 1), 12);

  const scored = store
    .filter((r) => r.id !== productId && (!cheaper || r.card.price < base.card.price))
    .map((r) => {
      let score = base.vec && r.vec ? dot(base.vec, r.vec) : 0;
      if (r.card.catName === base.card.catName) score += 0.1; // same department
      return { card: r.card, score };
    })
    .sort((a, b) => b.score - a.score);

  // Same idea as search: only keep products close to the best match, so a
  // small category isn't padded with unrelated items.
  const best = scored.length ? scored[0].score : 0;
  const close = scored.filter((s) => s.score >= best - 0.1).slice(0, n);

  return { base: base.card, products: close.map((s) => ({ ...s.card, score: Number(s.score.toFixed(3)) })) };
}

const status = () => ({ products: store.length, semanticReady, model: embedder.MODEL_ID, lastSync });

module.exports = { search, findSimilar, parseQuery, ensureFresh, scheduleRefresh, status };
