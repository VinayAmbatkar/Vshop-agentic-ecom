const { Product } = require("../models/products.js");
const express = require("express");
const rag = require("../services/rag/retriever");
const router = express.Router();

const escapeRegex = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// GET /api/search/ai?q=...&limit=24
// Semantic + keyword (hybrid) search for shoppers. Understands price and
// rating phrases ("under 2000", "4 star", "cheapest") and returns full product
// documents in relevance order plus a human-readable summary of the filters.
router.get("/ai", async (req, res) => {
  const q = String(req.query.q || "").trim().slice(0, 300);
  if (!q) return res.status(400).json({ msg: "Query is required" });
  try {
    const result = await rag.search({ query: q, limit: req.query.limit || 24 });
    const ids = result.products.map((p) => p.id);
    const docs = await Product.find({ _id: { $in: ids } }).populate("category");
    const byId = new Map(docs.map((d) => [d.id, d]));
    return res.status(200).json({
      query: q,
      products: ids.map((id) => byId.get(id)).filter(Boolean),
      summary: result.summary,
      filters: {
        text: result.parsed.text,
        maxPrice: result.parsed.maxPrice,
        minPrice: result.parsed.minPrice,
        minRating: result.parsed.minRating,
        sort: result.parsed.sort,
      },
      mode: result.mode,
    });
  } catch (err) {
    console.error("search/ai failed:", err);
    return res.status(500).json({ msg: "Server error" });
  }
});

// GET /api/search?q=...[&page=1&perPage=10]
// Plain keyword search on name / brand / category (used by the admin panel).
router.get("/", async (req, res) => {
  try {
    const query = String(req.query.q || "").trim().slice(0, 200);
    if (!query) return res.status(400).json({ msg: "Query is required" });

    const pattern = escapeRegex(query);
    const filter = {
      $or: [
        { name: { $regex: pattern, $options: "i" } },
        { brand: { $regex: pattern, $options: "i" } },
        { catName: { $regex: pattern, $options: "i" } },
      ],
    };

    if (req.query.page && req.query.perPage) {
      const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
      const perPage = Math.min(Math.max(parseInt(req.query.perPage, 10) || 10, 1), 100000);
      const [total, items] = await Promise.all([
        Product.countDocuments(filter),
        Product.find(filter).populate("category").skip((page - 1) * perPage).limit(perPage),
      ]);
      return res.status(200).json({ products: items, totalPages: Math.ceil(total / perPage), page });
    }

    const items = await Product.find(filter);
    return res.json(items);
  } catch (err) {
    res.status(500).json({ msg: "Server error" });
  }
});

module.exports = router;
