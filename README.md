<div align="center">

<img src="client/public/logo.jpg" alt="Vshops - Local Shopping Made Easy" width="420" />

### Local shopping made easy, now with an AI agent that shops with you.

<p>
  <img src="https://img.shields.io/badge/React-18-61dafb?style=flat-square&logo=react&logoColor=white" alt="React 18" />
  <img src="https://img.shields.io/badge/Node.js-Express-3c873a?style=flat-square&logo=node.js&logoColor=white" alt="Node + Express" />
  <img src="https://img.shields.io/badge/MongoDB-Mongoose-47a248?style=flat-square&logo=mongodb&logoColor=white" alt="MongoDB" />
  <img src="https://img.shields.io/badge/AI-Claude%20Opus%205.5-c45fb4?style=flat-square" alt="Claude Opus 5.5" />
  <img src="https://img.shields.io/badge/MUI-5-007fff?style=flat-square&logo=mui&logoColor=white" alt="MUI 5" />
</p>

<a href="#-vshop-ai-the-agentic-cart">Vshop AI</a> ·
<a href="#-features">Features</a> ·
<a href="#-getting-started">Getting started</a> ·
<a href="#-how-the-agent-works">How the agent works</a> ·
<a href="#-design-system">Design system</a>

</div>

<br />

## ✨ Overview

Vshop is a full-stack e-commerce platform with two apps:

| App | What it is | Port |
| --- | --- | --- |
| **`client/`** | The storefront that shoppers use, with the **Vshop AI** shopping agent built in | `3008` |
| **`server/`** | REST API (Express + MongoDB), image uploads (Cloudinary) and the AI agent endpoint | `PORT` in `.env` |

<br />

## <img src="docs/vshop-ai-icon.svg" width="28" align="center" alt="" /> Vshop AI: the agentic cart

Vshop AI is a shopping agent that lives in a chat drawer on every page. Shoppers describe what they want in plain words and the agent **searches the real catalogue, compares products and adds items to their cart on its own**.

| | Feature | Try asking |
| --- | --- | --- |
| 🛍️ | **Shop by just asking.** Natural-language search across names, brands and categories, with price and rating filters. | *"Running shoes under Rs 3000"* |
| 🛒 | **It fills your cart for you.** The agent picks the right product and adds it, removes items, or tells you what's in your cart. | *"Add the best rated headphones to my cart"* |
| 📊 | **Compare in seconds.** Price, rating and discount side by side. | *"Compare the top 3 phones"* |
| 🎁 | **Gift ideas, sorted.** Picks that are in stock and within budget. | *"A gift for my sister under Rs 1500"* |

### The experience

- **Chat drawer** slides in from the right, with a gradient greeting, a soft glow that grows while the agent thinks, shimmer loading lines and replies that type out word by word.
- **Agentic product cards** appear right under each reply: image, rating, price, discount and a one-tap **Add to cart** that switches to **In cart**.
- **Action chips** confirm what the agent did, for example *"Added to cart: Wireless Headphones"*.
- **Guided tour**: a **Tour** button opens an Apple-style modal over a blurred page, with a short animated demo of each feature (the view zooms into the chat as a request types out, then pulls back to the result).
- **Ask AI on any product**: every product card has an AI button that opens the chat about that product and suggests alternatives.
- **Friendly mark**: a shopping bag with a face, which hops and blinks while the agent is working.

> [!NOTE]
> **Free models supported:** set `LLM_PROVIDER=groq` (or `gemini`, `nvidia`, `openrouter`) and a free `LLM_API_KEY` instead of an Anthropic key. See [`server/.env.example`](server/.env.example) for where to get each key.
>
> Without any model key the chat still works in **basic mode**: it answers straight from the RAG retriever (semantic search, similar products, deal checks) without Claude writing the reply. Add a key to unlock the full agent.

<br />

## 🧩 Features

**Storefront** (`client/`)
- Home with banner slider, category carousel, popular, new and featured product rows
- Listing pages with filters (price range, rating, sub-category) and grid/list views
- Product details with image zoom, sizes / RAM / weight options, reviews and related products
- Cart, wishlist ("My List"), checkout, orders and account pages
- Search, location picker, Google sign-in (Firebase) and responsive mobile layout

**API** (`server/`)
- REST endpoints for products, categories, cart, wishlist, orders, reviews, users and banners
- JWT auth, Cloudinary image hosting, Razorpay and Stripe payment SDKs
- `POST /api/agent/chat`, the Vshop AI agent

<br />

## 🚀 Getting started

### Prerequisites

- **Node.js 20+**
- A **MongoDB** database (local or Atlas)
- A **Cloudinary** account for product images
- A free **Groq / Gemini / NVIDIA** API key, or an **Anthropic** key, for Vshop AI (optional; see basic mode above)

### 1. Install

```bash
git clone <your-repo-url> vshop && cd vshop

cd server && npm install
cd ../client && npm install
```

### 2. Configure

**`server/.env`**

```env
PORT=4000
CONNECTION_STRING=mongodb+srv://<user>:<password>@<cluster>/<db>
JSON_WEB_TOKEN_SECRET_KEY=<any-long-random-string>

cloudinary_Config_Cloud_Name=<cloud-name>
cloudinary_Config_api_key=<api-key>
cloudinary_Config_api_secret=<api-secret>

# Vshop AI: a free provider (groq | gemini | nvidia | openrouter)...
LLM_PROVIDER=groq
LLM_API_KEY=<your-free-api-key>
# ...or Claude instead:
# ANTHROPIC_API_KEY=<your-anthropic-api-key>
```

**`client/.env`**

```env
REACT_APP_API_URL=http://localhost:4000
```

### 3. Run

Open two terminals:

```bash
cd server && npm start     # API          → http://localhost:4000
cd client && npm start     # Storefront   → http://localhost:3008
```

<br />

## 🧠 How the agent works

The agent runs on your own server, in a tool-use loop with an LLM: **GPT-OSS 120B on Groq** (free) by default, or Gemini, NVIDIA NIM or **Claude Opus 5.5**. The model decides which tools to call, and the server runs them against MongoDB and sends the results back until the answer is ready.

```mermaid
sequenceDiagram
    participant S as Shopper
    participant C as Chat drawer
    participant A as Agent API
    participant L as Claude
    participant DB as MongoDB
    S->>C: Add the best rated headphones to my cart
    C->>A: Message, history and login token
    loop Until Claude has an answer
        A->>L: Conversation and tool list
        L-->>A: Tool call such as search_products
        A->>DB: Run the tool
        DB-->>A: Products or cart data
        A-->>L: Tool result
    end
    L-->>A: Short friendly reply
    A-->>C: Reply, product cards and actions
    C->>S: Typed reply, cards and Added to cart chip
```

**Step by step**

1. The shopper types a request in the chat drawer.
2. The drawer sends the message and recent history to `POST /api/agent/chat`, with the shopper's login token in the `Authorization` header.
3. Claude picks a tool (for example `search_products` or `add_to_cart`), the server runs it against MongoDB and returns the result. This repeats up to 6 rounds.
4. Claude writes a short reply, and the server returns it with the product cards and any cart actions.
5. The drawer types out the reply, shows the cards and confirms actions like *Added to cart*.

### Tools the agent can use

| Tool | What it does |
| --- | --- |
| `search_products` | **RAG hybrid search** (meaning + keywords) with optional price range, `minRating` and sort |
| `find_similar` | Nearest products to a given one by embedding, optionally only cheaper ones |
| `get_product_details` | Description, sizes, RAM, weight options and stock for one product |
| `view_cart` | The shopper's cart items and total |
| `add_to_cart` | Adds a product (checks stock and duplicates) |
| `remove_from_cart` | Removes an item from the shopper's cart |

### Guardrails

- The agent may only recommend products the tools actually returned. It never invents products, prices or stock.
- The shopper's identity comes from the verified JWT, never from the request body or the model. Cart tools refuse to run when nobody is signed in.
- Rate limited to 15 messages per minute per IP (60 searches per minute).
- Every tool input is validated, and failures go back to Claude as errors instead of crashing the request.
- With Claude, uses Anthropic's server-side **fallback model** and `effort: low` for fast replies. With any provider, if the model errors, is rate limited or unreachable, the shopper still gets RAG search results.

### API

```http
POST /api/agent/chat
Content-Type: application/json
Authorization: Bearer <login token>

{
  "message": "Running shoes under Rs 3000",
  "history": [{ "role": "user", "content": "..." }, { "role": "assistant", "content": "..." }],
  "userName": "Asha"
}
```

```json
{
  "reply": "Here are 3 great picks under Rs 3000...",
  "products": [{ "id": "...", "name": "...", "price": 2499, "rating": 4.5, "image": "..." }],
  "actions": [{ "type": "added_to_cart", "productId": "...", "name": "...", "quantity": 1 }],
  "mode": "ai"
}
```

<br />

## 🔎 RAG search

Search and the agent share one retrieval layer in [`server/src/services/rag/`](server/src/services/rag/).

```mermaid
flowchart LR
    Q["Query: spiritual books under 200"] --> P["Query parser<br/>text + price, rating, sort"]
    P --> E["Embed query<br/>bge-small, local"]
    P --> K["Keyword match<br/>name, brand, category"]
    E --> V["Cosine similarity<br/>vs product vectors"]
    V --> H["Hybrid score<br/>0.75 semantic + 0.25 keyword"]
    K --> H
    H --> F["Filters + relative cutoff"] --> R["Ranked products"]
    R --> S["/api/search/ai<br/>search page"]
    R --> A["search_products<br/>Claude agent"]
```

- **Embeddings run locally** with [`bge-small-en-v1.5`](https://huggingface.co/BAAI/bge-small-en-v1.5) via transformers.js, so there is no embedding API key or cost. The model (about 34 MB) downloads on first start.
- **Indexing:** each product's name, brand, category, description and options become one vector, stored in the `product_embeddings` collection. Only changed products are re-embedded (content hash), and any product create, update or delete in the admin triggers a re-sync.
- **Hybrid ranking:** semantic similarity finds meaning ("warm jacket for winter"), keyword overlap catches exact names ("iphone"). The cutoff is relative to the best match and the catalogue median, because small embedding models squeeze scores into a narrow band.
- **Query understanding:** phrases like *under 2000*, *between 500 and 1000*, *4 star*, *cheapest*, *best rated* and *in stock* become filters, and the search page shows them in an AI summary strip.
- **Scale:** vectors are searched in memory, which is fine up to roughly 10k products. Beyond that, move them to an Atlas Vector Search index.

Try it: `cd server && npm run rag:check -- "gift for a book lover" "cold drinks under 100"`

**Demo catalogue:** `npm run seed` (in `server/`) adds about 190 products: real product photos from [dummyjson.com](https://dummyjson.com) across beauty, electronics, fashion, home, accessories, grocery and sports, plus a **Marvel Store** with 16 fan-merch items and generated artwork. Images are re-hosted on Cloudinary and the search index is rebuilt automatically. `npm run seed:preview` shows what would be added, and `npm run seed:remove` deletes exactly what the seed added.

**Ask AI on a product** opens the chat with quick actions: *Tell me about it*, *Cheaper alternatives*, *Similar products*, *Is it a good deal?* and *Compare*. These are backed by `find_similar`.

<br />

## ☁️ Deploy

| Piece | Host | Config |
| --- | --- | --- |
| API (`server/`) | Render | [`render.yaml`](render.yaml) blueprint, health check at `/healthz` |
| Storefront (`client/`) | Vercel | Root directory `client`, env `REACT_APP_API_URL=<render url>` |
| Database | MongoDB Atlas | Network access must allow Render (`0.0.0.0/0` on the free tier) |

1. **API:** Render, then *New*, *Blueprint*, then this repo. Fill in the prompted secrets (`CONNECTION_STRING`, Cloudinary keys, `LLM_API_KEY`). Leave `CORS_ORIGINS` empty for now.
2. **Storefront:** in Vercel, import the repo with root directory `client`. Set `REACT_APP_API_URL` to the Render URL.
3. **Lock down CORS:** set `CORS_ORIGINS` on Render to the Vercel URL(s), comma-separated, and redeploy.
4. Check `https://<render url>/healthz`. It shows `"semanticReady": true` once the index is built.

> [!NOTE]
> Render's free plan sleeps after 15 idle minutes, and the first request after that takes about 30 to 50 seconds. Open `/healthz` a minute before a demo.

<br />

## 🎨 Design system

A soft pastel palette with near-black text, the Inter typeface, 16px card corners and calm motion that respects *reduced motion* settings.

| Tone | Background | Accent |
| --- | --- | --- |
| Peach | ![#f6e4d3](https://img.shields.io/badge/-%23f6e4d3-f6e4d3?style=flat-square) | ![#d9804f](https://img.shields.io/badge/-%23d9804f-d9804f?style=flat-square) |
| Lavender | ![#e6e1ea](https://img.shields.io/badge/-%23e6e1ea-e6e1ea?style=flat-square) | ![#5b3fa0](https://img.shields.io/badge/-%235b3fa0-5b3fa0?style=flat-square) |
| Mint | ![#e1ecdb](https://img.shields.io/badge/-%23e1ecdb-e1ecdb?style=flat-square) | ![#4f9d4b](https://img.shields.io/badge/-%234f9d4b-4f9d4b?style=flat-square) |
| Pink | ![#fbe4f6](https://img.shields.io/badge/-%23fbe4f6-fbe4f6?style=flat-square) | ![#b04fca](https://img.shields.io/badge/-%23b04fca-b04fca?style=flat-square) |
| Ink | ![#ffffff](https://img.shields.io/badge/-%23ffffff-ffffff?style=flat-square) | ![#111114](https://img.shields.io/badge/-%23111114-111114?style=flat-square) |

Theme tokens live in [`client/src/styles/theme.css`](client/src/styles/theme.css), which loads after the base styles so the look can be changed in one place.

<br />

## 📁 Project structure

```text
vshop/
├── client/                          # Storefront (React 18, CRA)
│   ├── public/
│   └── src/
│       ├── components/              # Reusable UI (PascalCase folder per component)
│       │   ├── AgentChat/           # Vshop AI chat drawer, product cards, icon
│       │   ├── AgentTour/           # Apple-style feature tour with animated demo
│       │   └── Header/  ProductItem/  HomeBanner/  Banners/  ...
│       ├── pages/                   # Route-level screens: Home, Listing, Cart, Checkout, ...
│       ├── context/MyContext.js     # Global app context (provider lives in App.js)
│       ├── services/api.js          # Axios wrappers for the REST API
│       ├── config/firebase.js       # Third-party SDK setup
│       ├── utils/                   # Pure helpers (image URLs, ...)
│       ├── styles/                  # App.css, responsive.css, theme.css (design tokens)
│       ├── assets/                  # Images
│       ├── App.js                   # Routes + context provider
│       └── index.js                 # React entry
├── server/                          # REST API (Express + Mongoose)
│   ├── src/
│   │   ├── server.js                # Entry: connect DB, listen, warm up RAG + LLM
│   │   ├── app.js                   # Express app: middleware, /healthz, /api
│   │   ├── config/                  # env, db, cors, cloudinary
│   │   ├── middlewares/             # auth (JWT), rate limits, error handler
│   │   ├── routes/                  # index.js mounts every router under /api
│   │   │   ├── agent.js             # Vshop AI agent loop and tools
│   │   │   └── products.js  cart.js  orders.js  search.js  ...
│   │   ├── models/                  # Mongoose schemas
│   │   └── services/rag/            # Local embeddings + hybrid retriever
│   ├── scripts/                     # seed / rag-check CLIs
│   └── uploads/                     # Multer temp files (git-ignored)
├── docs/                            # README assets
└── render.yaml                      # Render blueprint for the API
```

<br />

## 🛠️ Tech stack

| Layer | Tools |
| --- | --- |
| Frontend | React 18, React Router 6, MUI 5, Bootstrap 4, Swiper, React Slick |
| Backend | Node.js, Express, Mongoose, JWT, Multer |
| AI | Anthropic SDK (`@anthropic-ai/sdk`), Claude Opus 5.5 with tool use |
| Media and payments | Cloudinary, Razorpay, Stripe, Firebase Auth |

<br />

<div align="center">
  <img src="docs/vshop-ai-icon.svg" width="40" alt="" />
  <p><sub>Built with care for local shoppers · Vshop</sub></p>
</div>
