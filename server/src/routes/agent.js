// Vshop AI shopping agent.
// POST /api/agent/chat  { message, history: [{role, content}], userName }  (Authorization: Bearer <jwt>)
// -> { reply, products: [...], actions: [...], mode: "ai" | "basic" }
//
// An LLM runs a tool-use loop over the store's own data: RAG search, similar
// products, product details, and the signed-in user's cart. The model is
// either Claude (ANTHROPIC_API_KEY) or a free OpenAI-compatible provider
// (LLM_PROVIDER=groq|gemini|nvidia|openrouter|custom + LLM_API_KEY). Without
// credentials it answers from the RAG retriever alone, so the chat still works.

const express = require("express");
const mongoose = require("mongoose");
const Anthropic = require("@anthropic-ai/sdk");
const jwt = require("jsonwebtoken");
const { Product } = require("../models/products");
const { Cart } = require("../models/cart");
const rag = require("../services/rag/retriever");

const router = express.Router();

const MODEL = "claude-opus-5-5";
const MAX_TOOL_ROUNDS = 6;
const MAX_HISTORY = 12;

// Free / OpenAI-compatible providers. Pick one with LLM_PROVIDER + LLM_API_KEY
// (and optionally LLM_MODEL) in .env. Model names change over time: check the
// provider's console if a default stops working.
const OPENAI_COMPATIBLE = {
  groq: { baseURL: "https://api.groq.com/openai/v1", model: "openai/gpt-oss-120b" },
  gemini: { baseURL: "https://generativelanguage.googleapis.com/v1beta/openai/", model: "gemini-2.5-flash" },
  nvidia: { baseURL: "https://integrate.api.nvidia.com/v1", model: "meta/llama-3.3-70b-instruct" },
  openrouter: { baseURL: "https://openrouter.ai/api/v1", model: "meta-llama/llama-3.3-70b-instruct:free" },
  // Any other OpenAI-compatible server (e.g. local Ollama): set LLM_BASE_URL and LLM_MODEL.
  custom: { baseURL: "", model: "" },
};
const compatBaseURL = (provider) => process.env.LLM_BASE_URL || OPENAI_COMPATIBLE[provider].baseURL;

// Which model writes the replies: "anthropic", an OpenAI-compatible provider, or null (basic mode).
function activeProvider() {
  const name = (process.env.LLM_PROVIDER || "").trim().toLowerCase();
  if (name && name !== "anthropic") {
    if (!OPENAI_COMPATIBLE[name]) {
      console.error(`agent: unknown LLM_PROVIDER "${name}" (use ${Object.keys(OPENAI_COMPATIBLE).join(", ")} or anthropic)`);
      return null;
    }
    if (name === "custom" && !(process.env.LLM_BASE_URL && process.env.LLM_MODEL)) {
      console.error("agent: LLM_PROVIDER=custom needs LLM_BASE_URL and LLM_MODEL");
      return null;
    }
    return process.env.LLM_API_KEY ? name : null;
  }
  return process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN ? "anthropic" : null;
}

let client = null;
const getClient = () => {
  if (!client) client = new Anthropic();
  return client;
};

const activeModel = (provider) =>
  provider === "anthropic" ? MODEL : process.env.LLM_MODEL || OPENAI_COMPATIBLE[provider]?.model;

// Result of the startup check, shown on /healthz so a bad key or retired model
// is visible instead of silently falling back to basic mode.
const llmStatus = { provider: null, model: null, ok: null, error: null };

async function checkLLM() {
  const provider = activeProvider();
  Object.assign(llmStatus, { provider, model: provider ? activeModel(provider) : null, ok: null, error: null });
  if (!provider) {
    console.log("agent: no LLM key set - chat runs in basic mode (RAG search only)");
    return llmStatus;
  }
  try {
    if (provider === "anthropic") {
      await getClient().messages.create({ model: MODEL, max_tokens: 5, messages: [{ role: "user", content: "hi" }] });
    } else {
      await getCompatClient(provider).chat.completions.create({
        model: llmStatus.model,
        messages: [{ role: "user", content: "hi" }],
        max_tokens: 5,
      });
    }
    llmStatus.ok = true;
    console.log(`agent: ${provider} / ${llmStatus.model} is ready`);
  } catch (err) {
    llmStatus.ok = false;
    llmStatus.error = `${err.status || ""} ${err.message}`.trim();
    const hint =
      err.status === 404
        ? "The model name is wrong or retired. Set LLM_MODEL in .env to a model from your provider's console."
        : err.status === 401
        ? "The API key was rejected. Check LLM_API_KEY / ANTHROPIC_API_KEY."
        : "";
    console.error(
      [
        "",
        `  !! agent: ${provider} / ${llmStatus.model} FAILED: ${llmStatus.error}`,
        hint && `  !! ${hint}`,
        "  !! Chat will fall back to basic mode (RAG search only).",
        "",
      ]
        .filter((l) => l !== false)
        .join("\n")
    );
  }
  return llmStatus;
}

let compatClient = null;
const getCompatClient = (provider) => {
  if (!compatClient || compatClient._vshopProvider !== provider) {
    const OpenAI = require("openai");
    compatClient = new OpenAI({ apiKey: process.env.LLM_API_KEY, baseURL: compatBaseURL(provider) });
    compatClient._vshopProvider = provider;
  }
  return compatClient;
};

const SYSTEM_PROMPT = `You are Vshop AI, the shopping assistant inside the Vshop online store (prices in Indian Rupees, Rs). You are the Vshop AI agent made by Vinay Ambatkar: if asked who you are or who made you, say exactly that.

You help shoppers find products, compare them, and manage their cart using the tools provided. Always use search_products (or find_similar for alternatives to a specific product) before recommending anything: only recommend products the tools returned, and never invent products, prices, stock or ratings. search_products understands meaning, so pass the shopper's need in natural words ("warm winter jacket", "gift for a book lover") rather than single keywords.

If search_products returns no products, tell the shopper plainly that Vshop doesn't seem to carry that right now. Never offer unrelated products as a substitute (no drinks for "toys"); at most suggest a closely related search. Only describe a returned product as matching the request if it actually is that kind of product.

When asked whether a product is a good deal, compare its price and discount with find_similar results. When comparing, mention the concrete differences in price, rating and discount.

When the shopper asks you to add something to their cart, find the exact product first, then call add_to_cart. If several products could match, show the options and ask which one they want instead of guessing. Before removing items, make sure you have the right cart item from view_cart.

The store UI renders every product you look up as a card under your reply, so do not repeat full product listings. Write a short, friendly reply (2-4 sentences, or a few short bullets when comparing). Plain text only: no markdown headings, tables or links.`;

const tools = [
  {
    name: "search_products",
    description:
      "Semantic search over the store catalogue (understands meaning, not just keywords; also matches names, brands and categories exactly). Optionally filter by price range and minimum rating, and sort. Returns up to `limit` products ranked by relevance, with id, name, brand, category, price, oldPrice, discount, rating and stock.",
    input_schema: {
      type: "object",
      properties: {
        query: { type: "string", description: "What the shopper wants in natural words, e.g. 'comfortable running shoes' or 'samsung tablet'" },
        maxPrice: { type: "number", description: "Maximum price in Rs" },
        minPrice: { type: "number", description: "Minimum price in Rs" },
        minRating: { type: "number", description: "Minimum rating from 0 to 5" },
        sort: { type: "string", enum: ["relevance", "price_asc", "price_desc", "rating", "discount"], description: "Default relevance; 'discount' for deals and offers" },
        limit: { type: "integer", description: "Max results (1-8), default 6" },
      },
      required: ["query"],
      additionalProperties: false,
    },
  },
  {
    name: "find_similar",
    description:
      "Find products most similar to a given product (by meaning of its name, category and description). Set cheaper=true to only return cheaper alternatives. Use for 'alternatives', 'something like this', 'cheaper option' and 'is this a good deal'.",
    input_schema: {
      type: "object",
      properties: {
        productId: { type: "string" },
        cheaper: { type: "boolean", description: "Only products cheaper than this one" },
        limit: { type: "integer", description: "Max results (1-8), default 5" },
      },
      required: ["productId"],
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

const strip = ({ score, subCatName, ...card }) => card;

// RAG retrieval: hybrid semantic + keyword search (see rag/retriever.js).
async function searchProducts({ query, maxPrice, minPrice, minRating, sort, limit }) {
  const num = (v) => (typeof v === "number" && isFinite(v) ? v : undefined);
  const { products } = await rag.search({
    query,
    maxPrice: num(maxPrice),
    minPrice: num(minPrice),
    minRating: num(minRating),
    sort: sort && sort !== "relevance" ? sort : undefined,
    limit: Math.min(Math.max(parseInt(limit, 10) || 6, 1), 8),
  });
  return products.map(strip);
}

// Reads the signed-in shopper from the Bearer token. The user id is never
// taken from the request body, so one shopper can't edit another's cart.
function userFromRequest(req) {
  const secret = process.env.JSON_WEB_TOKEN_SECRET_KEY;
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  if (!secret || !token || token === "null" || token === "undefined") return null;
  try {
    const payload = jwt.verify(token, secret, { algorithms: ["HS256"] });
    return typeof payload.id === "string" ? payload.id : null;
  } catch {
    return null;
  }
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

    case "find_similar": {
      if (!isObjectId(input.productId)) return { result: { error: "invalid productId" }, isError: true };
      const n = Math.min(Math.max(parseInt(input.limit, 10) || 5, 1), 8);
      const found = await rag.findSimilar(input.productId, { cheaper: Boolean(input.cheaper), limit: n });
      if (!found) return { result: { error: "product not found" }, isError: true };
      const products = found.products.map(strip);
      return { result: { base: strip(found.base), count: products.length, products }, cards: products };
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

// Same tool-use loop for OpenAI-compatible providers (Groq, Gemini, NVIDIA, OpenRouter).
const compatTools = tools.map((t) => ({
  type: "function",
  function: { name: t.name, description: t.description, parameters: t.input_schema },
}));

const parseArgs = (raw) => {
  try {
    const v = JSON.parse(raw || "{}");
    // Open models often send null for optional fields: drop them.
    return Object.fromEntries(Object.entries(v || {}).filter(([, x]) => x !== null && x !== undefined));
  } catch {
    return {};
  }
};

async function runAgentCompat(provider, message, history, userId, userName) {
  const messages = [
    {
      role: "system",
      content:
        SYSTEM_PROMPT +
        "\n\n" +
        (userId
          ? `The shopper is signed in${userName ? ` as ${userName}` : ""}.`
          : "The shopper is not signed in: cart tools will fail, so ask them to sign in if they want cart changes.") +
        "\nNever write tool calls as text; use the provided tools. Never use markdown (no **, #, tables or links).",
    },
    ...sanitizeHistory(history),
  ];
  if (messages[messages.length - 1].role === "user") messages.pop();
  messages.push({ role: "user", content: message });

  const cards = new Map();
  const actions = [];
  const model = activeModel(provider);

  for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
    const response = await getCompatClient(provider).chat.completions.create({
      model,
      messages,
      tools: compatTools,
      tool_choice: "auto",
      temperature: 0.3,
      max_tokens: 1200,
    });
    const msg = response.choices?.[0]?.message;
    if (!msg) return { reply: "Done!", cards, actions };

    const calls = msg.tool_calls || [];
    if (!calls.length) {
      const reply = String(msg.content || "").replace(/\*\*|__|^#+\s*/gm, "").trim();
      return { reply: reply || "Done!", cards, actions };
    }

    messages.push({ role: "assistant", content: msg.content || "", tool_calls: calls });
    for (const call of calls) {
      let out;
      try {
        out = await runTool(call.function?.name, parseArgs(call.function?.arguments), userId);
      } catch (err) {
        console.error(`agent tool ${call.function?.name} failed:`, err);
        out = { result: { error: "tool failed" }, isError: true };
      }
      (out.cards || []).forEach((c) => cards.set(c.id, c));
      if (out.action) actions.push(out.action);
      messages.push({ role: "tool", tool_call_id: call.id, content: JSON.stringify(out.result) });
    }
  }

  return { reply: "Here's what I found so far.", cards, actions };
}

// Retrieval-only answer when no Anthropic credentials are configured. It still
// uses the RAG retriever, so meaning-based queries and price phrases work.
const SMALL_TALK = /^\s*(h+i+|he+y+|hello+|hola|namaste|yo|sup|good (morning|afternoon|evening)|thanks?( you)?|thank u|ok(ay)?|bye|what can you do)[\s!.?]*$/i;

// "Who are you / who made you": answered the same way in every mode, without a model call.
const CREATOR = "Vinay Ambatkar";
const CREATOR_GITHUB = "https://github.com/VinayAmbatkar/Vshop-agentic-ecom";
const IDENTITY = /\b(who\s*(are|r)\s*(you|u)|what\s*(are|r)\s*(you|u)\b(?!\s+(selling|offering|having))|who\s*(made|built|created|developed|designed|coded|programmed|owns)\s*(you|u|this|vshop)|your\s*(creator|maker|developer|owner|author)|who\s*is\s*behind|introduce\s*yourself|tell me about yourself|are you (an? )?(ai|bot|robot|human|chatgpt|gpt|claude))\b/i;
const IDENTITY_REPLY = `I'm Vshop AI, the shopping agent built into Vshop, made by ${CREATOR}. I search the catalogue by meaning, compare products, spot real deals and can add things to your cart. What are you shopping for today?`;

async function runBasic(message) {
  if (SMALL_TALK.test(message)) {
    return {
      reply: /thank/i.test(message)
        ? "You're welcome! Anything else I can find for you?"
        : /bye/i.test(message)
        ? "Bye! Happy shopping."
        : "Hi! I'm Vshop AI. Tell me what you're looking for, like \"cold drinks under 100\" or \"books on spirituality\", and I'll find it.",
      cards: new Map(),
      actions: [],
    };
  }
  const productMatch = message.match(/product id ([a-f0-9]{24})/i);
  if (productMatch) {
    const cheaper = /cheaper|budget|less expensive/i.test(message);
    const found = await rag.findSimilar(productMatch[1], { cheaper, limit: 6 });
    if (found) {
      const base = strip(found.base);
      const name = base.name.trim();
      const similar = found.products.map(strip);
      let reply;
      let cards = similar;
      if (/good deal/i.test(message)) {
        const peers = similar.slice(0, 3);
        const avg = peers.length ? peers.reduce((t, p) => t + p.price, 0) / peers.length : base.price;
        reply = `${name} is Rs ${base.price}${base.discount ? ` (${base.discount}% off)` : ""}. Similar products average Rs ${Math.round(avg)}, so it looks ${base.price <= avg ? "like a good deal" : "pricier than its alternatives"}.`;
        cards = [base, ...peers];
      } else if (/tell me about|compare/i.test(message)) {
        reply = `${name}${base.brand ? ` by ${base.brand}` : ""} costs Rs ${base.price} and is rated ${base.rating || 0}/5. Here it is alongside the closest alternatives.`;
        cards = [base, ...similar.slice(0, /compare/i.test(message) ? 2 : 4)];
      } else {
        reply = similar.length
          ? `Here are ${cheaper ? "cheaper " : ""}alternatives to ${name}. Tap Add to cart on any card to grab it.`
          : `I couldn't find ${cheaper ? "cheaper " : ""}alternatives to ${name} right now.`;
      }
      return { reply, cards: new Map(cards.map((p) => [p.id, p])), actions: [] };
    }
  }
  const result = await rag.search({ query: message, limit: 6 });
  const products = result.products.map(strip);
  const reply = products.length
    ? `I found ${result.summary}. Tap Add to cart on any card to grab it.`
    : `Sorry, Vshop doesn't seem to carry ${result.summary.replace(/^0 results for /, "")} right now. Try something like "phones under 20000", "perfume" or "today's deals".`;
  return { reply, cards: new Map(products.map((p) => [p.id, p])), actions: [] };
}

router.post("/chat", async (req, res) => {
  const { message, history, userName } = req.body || {};
  if (typeof message !== "string" || !message.trim()) {
    return res.status(400).json({ msg: "message is required" });
  }
  const text = message.trim().slice(0, 2000);
  const uid = userFromRequest(req);

  const name = typeof userName === "string" ? userName.slice(0, 60) : "";
  const provider = activeProvider();
  const send = (out, mode) =>
    res.status(200).json({
      reply: out.reply,
      products: [...out.cards.values()].slice(0, 8),
      actions: out.actions,
      mode,
    });

  if (IDENTITY.test(text)) {
    return res.status(200).json({
      reply: IDENTITY_REPLY,
      products: [],
      actions: [],
      about: { name: CREATOR, github: CREATOR_GITHUB },
      mode: "about",
    });
  }

  try {
    if (!provider) return send(await runBasic(text), "basic");
    const out =
      provider === "anthropic"
        ? await runAgent(text, history, uid, name)
        : await runAgentCompat(provider, text, history, uid, name);
    return send(out, "ai");
  } catch (err) {
    const status = err?.status;
    const label = provider === "anthropic" ? "ANTHROPIC_API_KEY" : "LLM_API_KEY";
    if (status === 401 || status === 403) {
      console.error(`agent: ${provider} authentication failed - check ${label}`);
      return res.status(500).json({ msg: "The assistant is not configured correctly." });
    }
    // Rate limits, network errors and model hiccups (e.g. an open model emitting
    // a malformed tool call) shouldn't leave the shopper empty-handed: answer
    // from RAG retrieval alone.
    console.error(`agent: ${provider} failed`, status || "", err.message);
    try {
      return send(await runBasic(text), "basic");
    } catch (fallbackErr) {
      console.error("agent: fallback failed", fallbackErr);
      return res.status(status === 429 ? 429 : 502).json({ msg: "The assistant is busy right now. Please try again in a moment." });
    }
  }
});

router.checkLLM = checkLLM;
router.llmStatus = llmStatus;

module.exports = router;
