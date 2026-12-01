// Seeds the store with a bigger demo catalogue so search has more to find.
//
//   node scripts/seed-products.js --dry-run   preview what would be added
//   node scripts/seed-products.js             add products (skips names that already exist)
//   node scripts/seed-products.js --remove    delete everything this script added
//
// Sources: ~175 products from dummyjson.com (a free demo-data API, real
// photos) plus 16 Marvel fan-merch products with generated artwork. All images
// are re-hosted on the store's Cloudinary. Every insert is recorded in the
// `seed_batches` collection, which is what --remove uses.

require("dotenv/config");
require("dns").setServers(["8.8.8.8", "1.1.1.1"]);
const mongoose = require("mongoose");
const cloudinary = require("cloudinary").v2;
const pLimit = require("p-limit");
const slugify = require("slugify");
const { Product } = require("../src/models/products");
const { Category } = require("../src/models/category");
const { productSvg } = require("./marvel-art");

const BATCH_ID = "vshop-demo-catalogue";
const LOCATION = "India"; // the storefront filters on exact location; existing products use India
const USD_TO_INR = 85;
const FOLDER = "vshop-seed";

const args = new Set(process.argv.slice(2));
const DRY = args.has("--dry-run");
const REMOVE = args.has("--remove");

cloudinary.config({
  cloud_name: process.env.cloudinary_Config_Cloud_Name,
  api_key: process.env.cloudinary_Config_api_key,
  api_secret: process.env.cloudinary_Config_api_secret,
  secure: true,
});

// dummyjson category -> [store category, sub category] (null sub = none).
// Names must match existing categories exactly, including trailing spaces.
const CATEGORY_MAP = {
  beauty: ["Beauty", "Makeup"],
  fragrances: ["Beauty", "Fragrances"],
  "skin-care": ["Beauty", "Skin Care"],
  "kitchen-accessories": ["Home & Kitchen", "Kitchen"],
  "home-decoration": ["Home & Kitchen", "Decor"],
  laptops: ["Electronics ", "Laptops"],
  smartphones: ["Electronics ", null], // IPhones / Android Phones by brand, below
  tablets: ["Electronics ", "Tabs"],
  "mobile-accessories": ["Electronics ", "Mobile Accessories"],
  "mens-shirts": ["Fashion", "Men"],
  "mens-shoes": ["Fashion", "Men"],
  tops: ["Fashion", "Women"],
  "womens-dresses": ["Fashion", "Women"],
  "womens-shoes": ["Fashion", "Women"],
  "mens-watches": ["Accessories", "Watches"],
  "womens-watches": ["Accessories", "Watches"],
  sunglasses: ["Accessories", "Sunglasses"],
  "womens-bags": ["Accessories", "Bags"],
  "womens-jewellery": ["Accessories", "Jewellery"],
  groceries: ["Grocery ", null],
  "sports-accessories": ["Gym ", null],
};

const SIZES = {
  "mens-shirts": ["S", "M", "L", "XL"],
  tops: ["S", "M", "L"],
  "womens-dresses": ["S", "M", "L"],
  "mens-shoes": ["UK 7", "UK 8", "UK 9", "UK 10"],
  "womens-shoes": ["UK 4", "UK 5", "UK 6", "UK 7"],
};

// Marvel fan merch. Art is generated (hero colours + generic motifs, no logos).
const MARVEL = [
  { name: "Spider-Man Web Sling Graphic Tee", sub: "Apparel", price: 699, old: 999, rating: 4.5, sizes: ["S", "M", "L", "XL"],
    art: { shape: "tee", bg: "#fde8e8", c1: "#d62828", c2: "#1d3fbb", motif: "web", mc: "#1f1f1f" },
    desc: "Soft cotton crew neck tee in classic red with a web print across the chest. Breathable for everyday wear and a must for any wall crawler fan." },
  { name: "Iron Man Arc Reactor Glow Tee", sub: "Apparel", price: 799, old: 1199, rating: 4.6, sizes: ["S", "M", "L", "XL"],
    art: { shape: "tee", bg: "#fff3d6", c1: "#a4161a", c2: "#f4b400", motif: "reactor", mc: "#38bdf8" },
    desc: "Deep red tee with a gold collar and an arc reactor print that glows in the dark. Premium combed cotton with a regular fit." },
  { name: "Captain America Vintage Star Hoodie", sub: "Apparel", price: 1499, old: 2199, rating: 4.7, sizes: ["S", "M", "L", "XL"],
    art: { shape: "hoodie", bg: "#e6ecfa", c1: "#1d3557", c2: "#c1121f", motif: "star", mc: "#ffffff" },
    desc: "Navy fleece hoodie with a bold white star and red hood lining. Warm, heavyweight and perfect for winter mornings." },
  { name: "Black Panther Vibranium Claw Hoodie", sub: "Apparel", price: 1599, old: 2299, rating: 4.8, sizes: ["M", "L", "XL"],
    art: { shape: "hoodie", bg: "#efe7fb", c1: "#141414", c2: "#6a3fb5", motif: "claws", mc: "#b388ff" },
    desc: "Jet black hoodie with purple claw mark print and a kangaroo pocket. Brushed fleece inside for a soft, warm feel." },
  { name: "Hulk Smash Coffee Mug", sub: "Home & Desk", price: 349, old: 499, rating: 4.4,
    art: { shape: "mug", bg: "#e5f6e5", c1: "#3a9d23", c2: "#5b2a86", motif: "word", motifArg: "SMASH", mc: "#ffd23f" },
    desc: "Big 450 ml ceramic mug in Hulk green with a comic style SMASH print. Microwave and dishwasher safe." },
  { name: "Loki Mischief Horned Mug", sub: "Home & Desk", price: 399, old: 549, rating: 4.3,
    art: { shape: "mug", bg: "#e7f3ea", c1: "#14532d", c2: "#c9a227", motif: "horns", mc: "#e3b341" },
    desc: "Emerald green ceramic mug with golden horn artwork, for the god of mischief in your office. Holds 350 ml." },
  { name: "Thor Mjolnir Hammer Replica", sub: "Collectibles", price: 2499, old: 3499, rating: 4.9,
    art: { shape: "hammer", bg: "#e9eef5", c1: "#8d99ae", c2: "#4a5568" },
    desc: "Desk sized hammer replica with a weighted metal look head and a leather wrapped handle. A statement piece for any shelf." },
  { name: "Avengers Assemble Snapback Cap", sub: "Apparel", price: 599, old: 899, rating: 4.2,
    art: { shape: "cap", bg: "#fdeee0", c1: "#1f2a44", c2: "#d62828", motif: "word", motifArg: "A", mc: "#ffd23f" },
    desc: "Structured snapback cap in navy with a red brim and embroidered front patch. Adjustable strap, one size fits most." },
  { name: "Spider-Man Kids School Backpack", sub: "Apparel", price: 1199, old: 1699, rating: 4.6,
    art: { shape: "backpack", bg: "#e4ecff", c1: "#d62828", c2: "#1d3fbb", motif: "web", mc: "#1f1f1f" },
    desc: "Lightweight 18 litre school bag with a web print, padded straps and a front zip pocket for snacks and stationery." },
  { name: "Groot Desk Planter", sub: "Home & Desk", price: 649, old: 899, rating: 4.7,
    art: { shape: "planter", bg: "#eef6e4", c1: "#8b5a2b", c2: "#4caf50" },
    desc: "Smiling wooden look resin planter for succulents and small plants. Drainage hole included. It is Groot, and it loves your desk." },
  { name: "Doctor Strange Eye of Agamotto Pendant", sub: "Collectibles", price: 899, old: 1299, rating: 4.5,
    art: { shape: "pendant", bg: "#f5efe0", c1: "#c9a227", motif: "eye", mc: "#2e8b57" },
    desc: "Antique gold finish pendant on a 60 cm chain with a green eye centrepiece. Comes in a gift box." },
  { name: "Scarlet Witch Chaos Magic Phone Case", sub: "Collectibles", price: 499, old: 799, rating: 4.1,
    art: { shape: "phonecase", bg: "#fde7ee", c1: "#9d0b28", c2: "#f472b6", motif: "star", mc: "#fda4af" },
    desc: "Slim shockproof phone case in deep scarlet with a raised camera bumper. Available for popular iPhone and Android models." },
  { name: "Venom Symbiote Gaming Mouse Pad", sub: "Home & Desk", price: 449, old: 699, rating: 4.4,
    art: { shape: "mousepad", bg: "#e9e9ee", c1: "#1a1a1a", c2: "#9ca3af", motif: "teeth", mc: "#ffffff" },
    desc: "Extended 80 x 30 cm gaming mouse pad with stitched edges and a non slip rubber base. Smooth cloth surface for fast aim." },
  { name: "Marvel Comics Retro Poster Set", sub: "Home & Desk", price: 549, old: 799, rating: 4.3,
    art: { shape: "poster", bg: "#fff6db", c1: "#1d3fbb", c2: "#d62828", motif: "bolt", mc: "#ffd23f" },
    desc: "Set of three A3 comic panel style posters on thick matte paper. Ready to frame for a game room or study." },
  { name: "Infinity Stones LED Night Lamp", sub: "Collectibles", price: 1299, old: 1899, rating: 4.8,
    art: { shape: "lamp", bg: "#f3ecff", c1: "#c9a227" },
    desc: "Warm white LED lamp with six coloured stone accents and a touch dimmer. USB powered, great as a night light." },
  { name: "Deadpool Chimichanga Crew Socks (2 Pairs)", sub: "Apparel", price: 299, old: 449, rating: 4.2,
    art: { shape: "socks", bg: "#fde8e8", c1: "#b5121b", c2: "#1f1f1f" },
    desc: "Two pairs of cushioned cotton crew socks in red and black stripes. Free size, fits UK 6 to 10." },
];

// ---------- helpers ----------
const niceInr = (x) => {
  if (x < 100) return Math.max(19, Math.round(x / 5) * 5);
  if (x < 1000) return Math.round(x / 10) * 10 - 1;
  return Math.round(x / 100) * 100 - 1;
};
const halfStar = (r) => Math.max(1, Math.min(5, Math.round(r * 2) / 2));
const keyOf = (s) => String(s).trim().toLowerCase();

async function uploadRemote(url, publicId) {
  if (DRY) return url;
  const res = await cloudinary.uploader.upload(url, {
    folder: FOLDER,
    public_id: publicId,
    overwrite: false,
    unique_filename: false,
    resource_type: "image",
  });
  return res.secure_url;
}

async function uploadSvg(svg, publicId) {
  if (DRY) return `svg:${publicId}`;
  const res = await cloudinary.uploader.upload(`data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`, {
    folder: FOLDER,
    public_id: publicId,
    overwrite: true,
    format: "png",
    resource_type: "image",
  });
  return res.secure_url;
}

// Finds or creates a category (sub categories are categories with parentId).
async function ensureCategory(name, parent, image, created) {
  const query = parent ? { name, parentId: parent._id.toString() } : { name, parentId: { $in: [null, ""] } };
  let cat = await Category.findOne(query);
  if (cat) return cat;
  const slug = slugify(parent ? `${parent.name.trim()} ${name}` : name, { lower: true, strict: true });
  const label = `${parent ? parent.name.trim() + " > " : ""}${name}`;
  if (DRY) {
    created.push({ label, id: null });
    return { _id: new mongoose.Types.ObjectId(), name, parentId: parent?._id?.toString() };
  }
  cat = await new Category({
    name,
    slug: (await Category.exists({ slug })) ? `${slug}-${Date.now()}` : slug,
    images: parent || !image ? [] : [image],
    color: parent ? undefined : "White",
    parentId: parent ? parent._id.toString() : undefined,
  }).save();
  created.push({ label, id: cat._id });
  return cat;
}

function buildDoc({ name, description, images, brand, price, oldPrice, discount, rating, stock, cat, sub, sizes, featured }) {
  return {
    name,
    description,
    images,
    brand: brand || "",
    price,
    oldPrice,
    discount,
    rating,
    countInStock: stock,
    catName: cat.name,
    catId: cat._id.toString(),
    category: cat._id,
    subCatId: sub ? sub._id.toString() : "",
    subCat: sub ? sub.name : "",
    subCatName: sub ? sub.name : "",
    isFeatured: Boolean(featured),
    size: sizes || [],
    productRam: [],
    productWeight: [],
    location: LOCATION,
  };
}

// ---------- remove ----------
async function remove() {
  const db = mongoose.connection.db;
  const batch = await db.collection("seed_batches").findOne({ _id: BATCH_ID });
  if (!batch) return console.log("Nothing to remove: no seed batch recorded.");
  const pr = await Product.deleteMany({ _id: { $in: batch.productIds } });
  const cr = await Category.deleteMany({ _id: { $in: batch.categoryIds } });
  await db.collection("product_embeddings").deleteMany({ _id: { $in: batch.productIds.map(String) } });
  await db.collection("seed_batches").deleteOne({ _id: BATCH_ID });
  console.log(`Removed ${pr.deletedCount} products and ${cr.deletedCount} categories. Images stay in Cloudinary folder "${FOLDER}".`);
}

// ---------- seed ----------
async function seed() {
  const existing = new Set((await Product.find({}, { name: 1 }).lean()).map((p) => keyOf(p.name)));
  const createdCats = [];
  const docs = [];
  const limit = pLimit(6);

  // 1. dummyjson products
  const res = await fetch("https://dummyjson.com/products?limit=0");
  if (!res.ok) throw new Error(`dummyjson returned ${res.status}`);
  const { products } = await res.json();
  const picked = products.filter((p) => CATEGORY_MAP[p.category] && !existing.has(keyOf(p.title)));
  console.log(`dummyjson: ${products.length} products, ${picked.length} to add`);

  // Categories first (sequentially, to avoid duplicate creates).
  const catCache = new Map();
  const getCat = async (catName, subName, image) => {
    const k = `${catName}|${subName || ""}`;
    if (catCache.has(k)) return catCache.get(k);
    const cat = await ensureCategory(catName, null, image, createdCats);
    const sub = subName ? await ensureCategory(subName, cat, null, createdCats) : null;
    const v = { cat, sub };
    catCache.set(k, v);
    return v;
  };
  const featuredPerCat = new Map();

  const resolved = [];
  for (const p of picked) {
    let [catName, subName] = CATEGORY_MAP[p.category];
    if (p.category === "smartphones") subName = /apple|iphone/i.test(`${p.brand} ${p.title}`) ? "IPhones" : "Android Phones ";
    resolved.push({ p, ...(await getCat(catName, subName, p.thumbnail)) });
  }

  let done = 0;
  await Promise.all(
    resolved.map(({ p, cat, sub }) =>
      limit(async () => {
        const urls = (p.images || []).slice(0, 2);
        const images = [];
        for (let i = 0; i < urls.length; i++) {
          images.push(await uploadRemote(urls[i], `dj-${p.id}-${i + 1}`));
        }
        const price = niceInr(p.price * USD_TO_INR);
        const discount = Math.max(5, Math.round(p.discountPercentage || 10));
        const oldPrice = Math.max(price + 1, niceInr(price / (1 - discount / 100)));
        const n = featuredPerCat.get(cat.name) || 0;
        const featured = p.rating >= 4.5 && n < 2;
        if (featured) featuredPerCat.set(cat.name, n + 1);
        docs.push(
          buildDoc({
            name: p.title,
            description: p.description,
            images,
            brand: p.brand,
            price,
            oldPrice,
            discount,
            rating: halfStar(p.rating),
            stock: Math.max(5, p.stock || 0),
            cat,
            sub,
            sizes: SIZES[p.category],
            featured,
          })
        );
        if (++done % 25 === 0) console.log(`  images: ${done}/${resolved.length}`);
      })
    )
  );

  // 2. Marvel fan merch
  const marvelToAdd = MARVEL.filter((m) => !existing.has(keyOf(m.name)));
  console.log(`marvel: ${marvelToAdd.length} to add`);
  for (const m of marvelToAdd) {
    const slug = slugify(m.name, { lower: true, strict: true });
    const image = await uploadSvg(productSvg(m.art), `marvel-${slug}`);
    const { cat, sub } = await getCat("Marvel Store", m.sub, image);
    docs.push(
      buildDoc({
        name: m.name,
        description: m.desc,
        images: [image],
        brand: "Marvel",
        price: m.price,
        oldPrice: m.old,
        discount: Math.round((1 - m.price / m.old) * 100),
        rating: m.rating,
        stock: 40 + Math.floor(Math.random() * 120),
        cat,
        sub,
        sizes: m.sizes,
        featured: m.rating >= 4.7,
      })
    );
  }

  console.log(`\nNew categories: ${createdCats.length ? createdCats.map((c) => c.label).join(", ") : "none"}`);
  const byCat = docs.reduce((a, d) => ((a[d.catName.trim()] = (a[d.catName.trim()] || 0) + 1), a), {});
  console.log("Products by category:", byCat);

  if (DRY) {
    console.log(`\nDry run: would add ${docs.length} products. Sample:`);
    docs.slice(0, 3).concat(docs.slice(-2)).forEach((d) => console.log(`  ${d.name} | ${d.catName.trim()} > ${d.subCatName || "-"} | Rs ${d.price} (was ${d.oldPrice}, ${d.discount}% off) | ${d.rating}★`));
    return;
  }

  const inserted = await Product.insertMany(docs);
  const catIds = createdCats.map((c) => c.id);
  await mongoose.connection.db.collection("seed_batches").updateOne(
    { _id: BATCH_ID },
    {
      $push: { productIds: { $each: inserted.map((d) => d._id) }, categoryIds: { $each: catIds } },
      $setOnInsert: { createdAt: new Date(), note: "Demo catalogue from scripts/seed-products.js. Undo with --remove." },
    },
    { upsert: true }
  );
  console.log(`\nInserted ${inserted.length} products.`);

  // Embed the new products now, so search finds them as soon as the server (re)loads.
  console.log("Building search embeddings for the new products...");
  const rag = require("../src/services/rag/retriever");
  await rag.ensureFresh({ force: true });
  console.log("Search index:", rag.status());
}

(async () => {
  await mongoose.connect(process.env.CONNECTION_STRING);
  try {
    if (REMOVE) await remove();
    else await seed();
  } finally {
    await mongoose.disconnect();
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
