// Vshop AI shopping agent.
// POST /api/agent/chat  { message, history: [{role, content}], userId }
// -> { reply, products: [...], actions: [...], mode: "ai" | "basic" }
//
// With ANTHROPIC_API_KEY set (or an `ant auth login` profile), Claude runs a
// tool-use loop over the store's own data: search, product details, and the
// signed-in user's cart. Without credentials it falls back to a keyword search
// so the chat drawer still works in development.

const express = require("express");
const mongoose = require("mongoose");
const Anthropic = require("@anthropic-ai/sdk");
const { Product } = require("../models/products");
const { Cart } = require("../models/cart");

const router = express.Router();

const MODEL = "claude-opus-5-5";
const MAX_TOOL_ROUNDS = 6;
const MAX_HISTORY = 12;

const hasCredentials = () =>
  Boolean(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN);

let client = null;
const getClient = () => {
  if (!client) client = new Anthropic();
  return client;
};

const SYSTEM_PROMPT = `You are Vshop AI, the shopping assistant inside the Vshop online store (prices in Indian Rupees, Rs).

You help shoppers find products, compare them, and manage their cart using the tools provided. Always use search_products before recommending anything: only recommend products the tools returned, and never invent products, prices, stock or ratings.

When the shopper asks you to add something to their cart, find the exact product first, then call add_to_cart. If several products could match, show the options and ask which one they want instead of guessing. Before removing items, make sure you have the right cart item from view_cart.

The store UI renders every product you look up as a card under your reply, so do not repeat full product listings. Write a short, friendly reply (2-4 sentences, or a few short bullets when comparing). Plain text only: no markdown headings, tables or links.`;

const tools = [
  {
    name: "search_products",
    description:
      "Search the store catalogue by keyword (matches product name, brand and category). Optionally filter by maximum price and minimum rating. Returns up to `limit` products with id, name, brand, category, price, oldPrice, discount, rating and stock.",
    input_schema: {
      type: "object",
      properties: {
        query: { type: "string", description: "Keywords, e.g. 'running shoes' or 'samsung'" },
        maxPrice: { type: "number", description: "Maximum price in Rs" },
        minRating: { type: "number", description: "Minimum rating from 0 to 5" },
        limit: { type: "integer", description: "Max results (1-8), default 6" },
      },
      required: ["query"],
      additionalProperties: false,
    },
  },
  {
    name: "get_product_details",
    description: "Get full details (description, sizes, RAM, weight options, stock) for one product by its id.",
    input_schema: {
      type: "object",
      properties: { productId: { type: "string" } },
      required: ["productId"],
      additionalProperties: false,
    },
  },
  {
    name: "view_cart",
    description: "List the items currently in the shopper's cart, with cart item ids, quantities and the cart total.",
    input_schema: { type: "object", properties: {}, additionalProperties: false },
  },
  {
    name: "add_to_cart",
    description: "Add a product to the shopper's cart. Requires the shopper to be signed in.",
    input_schema: {
      type: "object",
      properties: {
        productId: { type: "string" },
        quantity: { type: "integer", description: "Quantity, default 1" },
      },
      required: ["productId"],
      additionalProperties: false,
    },
  },
  {
    name: "remove_from_cart",
    description: "Remove one item from the shopper's cart, using the cart item id returned by view_cart.",
    input_schema: {
      type: "object",
      properties: { cartItemId: { type: "string" } },
      required: ["cartItemId"],
      additionalProperties: false,
    },
  },
];

// ---------- helpers ----------

const escapeRegex = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const toCard = (p) => ({
  id: p._id.toString(),
  name: p.name,
  brand: p.brand,
  catName: p.catName,
  price: p.price,
  oldPrice: p.oldPrice,
  discount: p.discount,
  rating: p.rating,
  countInStock: p.countInStock,
  image: p.images?.[0] || "",
});

const isObjectId = (id) => typeof id === "string" && mongoose.Types.ObjectId.isValid(id);

async function searchProducts({ query, maxPrice, minRating, limit }) {
  const words = String(query || "")
    .split(/\s+/)
    .filter((w) => w.length > 1)
    .slice(0, 6);
  const pattern = words.length ? words.map(escapeRegex).join("|") : escapeRegex(query || "");
  const filter = {
    $or: [
      { name: { $regex: pattern, $options: "i" } },
      { brand: { $regex: pattern, $options: "i" } },
      { catName: { $regex: pattern, $options: "i" } },
      { subCatName: { $regex: pattern, $options: "i" } },
    ],
  };
  if (typeof maxPrice === "number") filter.price = { $lte: maxPrice };
  if (typeof minRating === "number") filter.rating = { $gte: minRating };
  const n = Math.min(Math.max(parseInt(limit, 10) || 6, 1), 8);
  const items = await Product.find(filter).sort({ rating: -1 }).limit(n);
  return items.map(toCard);
}

async function getCart(userId) {
  const items = await Cart.find({ userId });
  return items.map((c) => ({
    cartItemId: c._id.toString(),
    productId: c.productId,
    productTitle: c.productTitle,
    price: c.price,
    quantity: c.quantity,
    subTotal: c.subTotal,
  }));
}

// Runs one tool call. Returns { result, cards, action } where cards/action are
// surfaced to the UI. userId comes from the request, never from the model.
async function runTool(name, input, userId) {
  switch (name) {
    case "search_products": {
      if (typeof input.query !== "string" || !input.query.trim()) {
        return { result: { error: "query is required" }, isError: true };
      }
      const products = await searchProducts(input);
      return { result: { count: products.length, products }, cards: products };
    }

    case "get_product_details": {
      if (!isObjectId(input.productId)) return { result: { error: "invalid productId" }, isError: true };
      const p = await Product.findById(input.productId);
      if (!p) return { result: { error: "product not found" }, isError: true };
      return {
        result: {
          ...toCard(p),
          description: String(p.description || "").slice(0, 1200),
          sizes: p.size?.filter(Boolean),
          ram: p.productRam?.filter(Boolean),
          weight: p.productWeight?.filter(Boolean),
        },
        cards: [toCard(p)],
      };
    }

    case "view_cart": {
      if (!userId) return { result: { error: "The shopper is not signed in." }, isError: true };
      const items = await getCart(userId);
      const total = items.reduce((t, i) => t + i.price * i.quantity, 0);
      return { result: { items, total } };
    }

    case "add_to_cart": {
      if (!userId) return { result: { error: "The shopper must sign in before adding to cart." }, isError: true };
      if (!isObjectId(input.productId)) return { result: { error: "invalid productId" }, isError: true };
      const p = await Product.findById(input.productId);
      if (!p) return { result: { error: "product not found" }, isError: true };
      if (p.countInStock < 1) return { result: { error: "product is out of stock" }, isError: true };

      const existing = await Cart.findOne({ productId: p._id.toString(), userId });
      if (existing) {
        return { result: { ok: false, msg: "This product is already in the cart." } };
      }
      const qty = Math.min(Math.max(parseInt(input.quantity, 10) || 1, 1), p.countInStock);
      const item = await new Cart({
        productTitle: p.name,
        image: p.images?.[0] || "",
        rating: p.rating || 0,
        price: p.price,
        quantity: qty,
        subTotal: p.price * qty,
        productId: p._id.toString(),
        userId,
        countInStock: p.countInStock,
      }).save();
      return {
        result: { ok: true, cartItemId: item._id.toString(), quantity: qty },
        action: { type: "added_to_cart", productId: p._id.toString(), name: p.name, quantity: qty },
      };
    }

    case "remove_from_cart": {
      if (!userId) return { result: { error: "The shopper is not signed in." }, isError: true };
      if (!isObjectId(input.cartItemId)) return { result: { error: "invalid cartItemId" }, isError: true };
      const removed = await Cart.findOneAndDelete({ _id: input.cartItemId, userId });
      if (!removed) return { result: { error: "cart item not found" }, isError: true };
      return {
        result: { ok: true },
        action: { type: "removed_from_cart", productId: removed.productId, name: removed.productTitle },
      };
    }

    default:
      return { result: { error: `unknown tool ${name}` }, isError: true };
  }
}

// Keep only well-formed text turns from the client, starting with a user turn.
function sanitizeHistory(history) {
  if (!Array.isArray(history)) return [];
  const turns = history
    .filter(
      (m) =>
        m &&
        (m.role === "user" || m.role === "assistant") &&
        typeof m.content === "string" &&
        m.content.trim()
    )
    .slice(-MAX_HISTORY)
    .map((m) => ({ role: m.role, content: m.content.slice(0, 4000) }));
  while (turns.length && turns[0].role !== "user") turns.shift();
  // Merge consecutive same-role turns so roles alternate.
  const merged = [];
  for (const t of turns) {
    const last = merged[merged.length - 1];
    if (last && last.role === t.role) last.content += "\n" + t.content;
    else merged.push({ ...t });
  }
  return merged;
}

// ---------- agent loop ----------

async function runAgent(message, history, userId, userName) {
  const messages = sanitizeHistory(history);
  if (messages.length && messages[messages.length - 1].role === "user") messages.pop();
  messages.push({ role: "user", content: message });

  const cards = new Map();
  const actions = [];
  const context = userId
    ? `The shopper is signed in${userName ? ` as ${userName}` : ""}.`
    : "The shopper is not signed in: cart tools will fail, so ask them to sign in if they want cart changes.";

  for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
    const response = await getClient().beta.messages.create({
      model: MODEL,
      max_tokens: 16000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: "low" },
      system: [
        { type: "text", text: SYSTEM_PROMPT, cache_control: { type: "ephemeral" } },
        { type: "text", text: context },
      ],
      tools,
      messages,
    });

    if (response.stop_reason === "refusal") {
      return { reply: "Sorry, I can't help with that one. Ask me about products or your cart!", cards, actions };
    }

    const toolUses = response.content.filter((b) => b.type === "tool_use");
    if (response.stop_reason !== "tool_use" || toolUses.length === 0) {
      const reply = response.content
        .filter((b) => b.type === "text")
        .map((b) => b.text)
        .join("\n")
        .trim();
      return { reply: reply || "Done!", cards, actions };
    }

    messages.push({ role: "assistant", content: response.content });

    const results = await Promise.all(
      toolUses.map(async (tu) => {
        let out;
        try {
          out = await runTool(tu.name, tu.input || {}, userId);
        } catch (err) {
          console.error(`agent tool ${tu.name} failed:`, err);
          out = { result: { error: "tool failed" }, isError: true };
        }
        (out.cards || []).forEach((c) => cards.set(c.id, c));
        if (out.action) actions.push(out.action);
        return {
          type: "tool_result",
          tool_use_id: tu.id,
          content: JSON.stringify(out.result),
          ...(out.isError ? { is_error: true } : {}),
        };
      })
    );
    messages.push({ role: "user", content: results });
  }

  return { reply: "Here's what I found so far.", cards, actions };
}

// Keyword fallback when no Anthropic credentials are configured.
async function runBasic(message) {
  const stop = /\b(show|me|find|i|want|need|looking|for|some|a|an|the|please|under|below|with|best|good|buy|get)\b/gi;
  const priceMatch = message.match(/(?:under|below|less than|<)\s*(?:rs\.?|₹)?\s*(\d+)/i);
  const query = message.replace(priceMatch ? priceMatch[0] : "", "").replace(stop, " ").replace(/\s+/g, " ").trim();
  const products = query
    ? await searchProducts({ query, maxPrice: priceMatch ? Number(priceMatch[1]) : undefined, limit: 6 })
    : [];
  const reply = products.length
    ? `I found ${products.length} product${products.length > 1 ? "s" : ""} matching "${query}". Tap Add to cart on any card to grab it.`
    : `I couldn't find anything for "${query || message}". Try a product name, brand or category like "shoes" or "laptop".`;
  return { reply, cards: new Map(products.map((p) => [p.id, p])), actions: [] };
}

router.post("/chat", async (req, res) => {
  const { message, history, userId, userName } = req.body || {};
  if (typeof message !== "string" || !message.trim()) {
    return res.status(400).json({ msg: "message is required" });
  }
  const text = message.trim().slice(0, 2000);
  const uid = typeof userId === "string" && userId ? userId : null;

  try {
    const mode = hasCredentials() ? "ai" : "basic";
    const out = mode === "ai" ? await runAgent(text, history, uid, userName) : await runBasic(text);
    return res.status(200).json({
      reply: out.reply,
      products: [...out.cards.values()].slice(0, 8),
      actions: out.actions,
      mode,
    });
  } catch (err) {
    if (err instanceof Anthropic.RateLimitError) {
      return res.status(429).json({ msg: "The assistant is busy right now. Please try again in a moment." });
    }
    if (err instanceof Anthropic.AuthenticationError) {
      console.error("agent: Anthropic authentication failed - check ANTHROPIC_API_KEY");
      return res.status(500).json({ msg: "The assistant is not configured correctly." });
    }
    if (err instanceof Anthropic.APIError) {
      console.error("agent: Anthropic API error", err.status, err.message);
      return res.status(502).json({ msg: "The assistant had a problem. Please try again." });
    }
    console.error("agent: unexpected error", err);
    return res.status(500).json({ msg: "Something went wrong." });
  }
});

module.exports = router;
