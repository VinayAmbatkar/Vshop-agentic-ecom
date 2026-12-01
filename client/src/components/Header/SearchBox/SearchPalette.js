import { useContext, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router-dom";
import {
  PiArrowElbowDownLeft,
  PiClockCounterClockwise,
  PiDotsThreeBold,
  PiMagnifyingGlass,
  PiSquaresFour,
  PiTag,
  PiTrendUp,
  PiX,
} from "react-icons/pi";
import { MyContext } from "../../../context/MyContext";
import { fetchDataFromApi } from "../../../services/api";
import { optimizeImg } from "../../../utils/image";
import { Sparkle } from "../../AgentChat";
import "./searchPalette.css";

const RECENT_KEY = "vshop_recent_searches";
const POPULAR = [
  "Phones under 20000",
  "Perfume",
  "Marvel gifts",
  "Cold drinks",
  "Spiritual books",
  "Shoes",
  "Laptops",
  "Kitchen essentials",
];
const TABS = [
  { id: "trending", label: "Trending", icon: PiTrendUp },
  { id: "categories", label: "Categories", icon: PiSquaresFour },
  { id: "deals", label: "Deals", icon: PiTag },
];

const readRecent = () => {
  try {
    const r = JSON.parse(localStorage.getItem(RECENT_KEY) || "[]");
    return Array.isArray(r) ? r.filter((x) => typeof x === "string").slice(0, 6) : [];
  } catch {
    return [];
  }
};
const saveRecent = (q) => {
  try {
    const next = [q, ...readRecent().filter((x) => x.toLowerCase() !== q.toLowerCase())].slice(0, 6);
    localStorage.setItem(RECENT_KEY, JSON.stringify(next));
  } catch {
    /* storage unavailable */
  }
};

const rs = (n) => `Rs ${Number(n || 0).toLocaleString("en-IN")}`;
const clean = (s) => String(s || "").trim();

// Small in-memory cache so reopening the palette is instant.
const cache = new Map();
const cachedFetch = (url) => {
  if (!cache.has(url)) {
    cache.set(
      url,
      fetchDataFromApi(url).then((res) => {
        if (!res || !Array.isArray(res.products)) cache.delete(url);
        return res;
      })
    );
  }
  return cache.get(url);
};

const ProductRow = ({ p, active, onPick, onHover }) => (
  <button type="button" className={`sp-row ${active ? "active" : ""}`} onClick={onPick} onMouseMove={onHover}>
    <span className="sp-row-img">{p.image ? <img src={optimizeImg(p.image, 96)} alt="" loading="lazy" /> : null}</span>
    <span className="sp-row-text">
      <b>{clean(p.name)}</b>
      <small>
        {[clean(p.catName), rs(p.price), p.discount > 0 ? `${p.discount}% off` : ""].filter(Boolean).join(" · ")}
      </small>
    </span>
    {active && <PiArrowElbowDownLeft className="sp-row-enter" />}
  </button>
);

const SearchPalette = ({ open, onClose }) => {
  const context = useContext(MyContext);
  const navigate = useNavigate();
  const inputRef = useRef(null);
  const listRef = useRef(null);

  const [query, setQuery] = useState("");
  const [tab, setTab] = useState("trending");
  const [recent, setRecent] = useState(readRecent);
  const [results, setResults] = useState(null); // { products, summary } for the current query
  const [loading, setLoading] = useState(false);
  const [active, setActive] = useState(0);
  const [trending, setTrending] = useState([]);
  const [deals, setDeals] = useState([]);

  const categories = useMemo(
    () => (Array.isArray(context.categoryData) ? context.categoryData : []).filter((c) => c?.name),
    [context.categoryData]
  );
  const q = query.trim();

  // Reset and focus on open; lock page scroll.
  useEffect(() => {
    if (!open) return;
    setRecent(readRecent());
    setActive(0);
    const t = setTimeout(() => inputRef.current?.focus(), 30);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      clearTimeout(t);
      document.body.style.overflow = prev;
    };
  }, [open]);

  // Browse panels load once, when first opened.
  useEffect(() => {
    if (!open) return;
    cachedFetch("/api/search/ai?q=top%20rated&limit=8").then((r) => Array.isArray(r?.products) && setTrending(r.products));
    cachedFetch("/api/search/ai?q=deals&limit=8").then((r) => Array.isArray(r?.products) && setDeals(r.products));
  }, [open]);

  // Live results while typing (debounced; stale responses are ignored).
  useEffect(() => {
    if (!q) {
      setResults(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    let live = true;
    const t = setTimeout(() => {
      cachedFetch(`/api/search/ai?q=${encodeURIComponent(q)}&limit=6`).then((r) => {
        if (!live) return;
        setLoading(false);
        setResults(Array.isArray(r?.products) ? r : { products: [], summary: "" });
      });
    }, 220);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [q]);

  // Categories (and sub-categories) whose name matches the query.
  const catMatches = useMemo(() => {
    if (!q) return [];
    const needle = q.toLowerCase();
    const out = [];
    for (const c of categories) {
      if (c.name.toLowerCase().includes(needle)) out.push({ id: c._id || c.id, name: clean(c.name), kind: "category", image: c.images?.[0] });
      for (const s of c.children || []) {
        if (s?.name?.toLowerCase().includes(needle))
          out.push({ id: s._id || s.id, name: clean(s.name), parent: clean(c.name), kind: "subCat", image: c.images?.[0] });
      }
    }
    return out.slice(0, 4);
  }, [q, categories]);

  // ---------- actions ----------
  const close = () => {
    setQuery("");
    onClose();
  };

  const runSearch = (text) => {
    const term = clean(text);
    if (!term) return;
    saveRecent(term);
    cachedFetch(`/api/search/ai?q=${encodeURIComponent(term)}&limit=24`).then((res) => {
      context.setSearchData(
        res && Array.isArray(res.products)
          ? res
          : { query: term, products: [], summary: "Search is unavailable right now. Please try again.", error: true }
      );
      navigate("/search");
    });
    close();
  };

  const openProduct = (p) => {
    if (q) saveRecent(q);
    navigate(`/product/${p.id}`);
    close();
  };

  const openCategory = (c) => {
    navigate(c.kind === "subCat" ? `/products/subCat/${c.id}` : `/products/category/${c.id}`);
    close();
  };

  const askAI = (text) => {
    close();
    context.askAgent?.(text);
  };

  // Flat, ordered list of everything the arrow keys can reach while typing.
  const items = useMemo(() => {
    if (!q) return [];
    return [
      ...(results?.products || []).map((p) => ({ type: "product", p, run: () => openProduct(p) })),
      ...catMatches.map((c) => ({ type: "category", c, run: () => openCategory(c) })),
      { type: "search", run: () => runSearch(q) },
      { type: "ai", run: () => askAI(q) },
    ];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, results, catMatches]);

  useEffect(() => setActive(0), [q, results]);

  useEffect(() => {
    listRef.current?.querySelector(".sp-row.active, .sp-action.active")?.scrollIntoView({ block: "nearest" });
  }, [active]);

  const onKeyDown = (e) => {
    if (e.key === "Escape") {
      e.preventDefault();
      if (query) setQuery("");
      else close();
      return;
    }
    if (!q) {
      if (e.key === "Enter") e.preventDefault();
      return;
    }
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((a) => (a + 1) % items.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((a) => (a - 1 + items.length) % items.length);
    } else if (e.key === "Enter") {
      e.preventDefault();
      // While results are still loading, Enter means "search for what I typed".
      if (loading && !results) runSearch(q);
      else items[active]?.run();
    }
  };

  if (!open) return null;

  // ---------- render ----------
  const products = results?.products || [];
  const idxOf = (type, i = 0) => {
    let n = 0;
    for (let k = 0; k < items.length; k++) {
      if (items[k].type === type) {
        if (n === i) return k;
        n++;
      }
    }
    return -1;
  };

  const browse = (
    <>
      <div className="sp-chips">
        {(recent.length ? recent : POPULAR.slice(0, 5)).map((r) => (
          <button type="button" key={r} className="sp-chip" onClick={() => runSearch(r)}>
            {recent.length ? <PiClockCounterClockwise /> : <PiMagnifyingGlass />}
            <span>{r}</span>
          </button>
        ))}
        <button type="button" className="sp-chip ai" onClick={() => askAI("")}>
          <Sparkle size={18} />
          <span>Ask Vshop AI</span>
        </button>
      </div>

      <div className="sp-body">
        <nav className="sp-nav" aria-label="Browse">
          {TABS.map((t) => {
            const Icon = t.icon;
            return (
              <button type="button" key={t.id} className={tab === t.id ? "on" : ""} onClick={() => setTab(t.id)}>
                <Icon />
                {t.label}
              </button>
            );
          })}
        </nav>

        <div className="sp-panel">
          {tab === "trending" && (
            <>
              {categories.length > 0 && (
                <div className="sp-icons">
                  {categories.slice(0, 8).map((c) => (
                    <button
                      type="button"
                      key={c._id || c.id}
                      className="sp-icon"
                      title={clean(c.name)}
                      onClick={() => openCategory({ id: c._id || c.id, kind: "category" })}
                    >
                      <span style={{ background: c.color && c.color.toLowerCase() !== "white" ? c.color : undefined }}>
                        {c.images?.[0] && <img src={optimizeImg(c.images[0], 120)} alt="" loading="lazy" />}
                      </span>
                      <small>{clean(c.name)}</small>
                    </button>
                  ))}
                </div>
              )}
              <h6 className="sp-label">Popular searches</h6>
              <div className="sp-tiles">
                {POPULAR.map((p, i) => (
                  <button type="button" key={p} className={`sp-tile t${i % 4}`} onClick={() => runSearch(p)}>
                    <b>{p}</b>
                    <PiMagnifyingGlass />
                  </button>
                ))}
              </div>
              {trending.length > 0 && (
                <>
                  <h6 className="sp-label">Top rated</h6>
                  <div className="sp-list">
                    {trending.slice(0, 5).map((p) => (
                      <ProductRow key={p.id} p={p} onPick={() => openProduct(p)} />
                    ))}
                  </div>
                </>
              )}
            </>
          )}

          {tab === "categories" && (
            <div className="sp-cats">
              {categories.map((c) => (
                <button
                  type="button"
                  key={c._id || c.id}
                  className="sp-cat"
                  onClick={() => openCategory({ id: c._id || c.id, kind: "category" })}
                >
                  <b>{clean(c.name)}</b>
                  <small>
                    {c.children?.length
                      ? c.children
                          .slice(0, 3)
                          .map((s) => clean(s.name))
                          .join(", ") + (c.children.length > 3 ? "…" : "")
                      : "Browse all"}
                  </small>
                  {c.images?.[0] && <img src={optimizeImg(c.images[0], 160)} alt="" loading="lazy" />}
                </button>
              ))}
            </div>
          )}

          {tab === "deals" && (
            <div className="sp-deals">
              {deals.map((p) => (
                <button type="button" key={p.id} className="sp-deal" onClick={() => openProduct(p)}>
                  {p.discount > 0 && <span className="sp-badge">{p.discount}% off</span>}
                  <span className="sp-deal-img">{p.image && <img src={optimizeImg(p.image, 200)} alt="" loading="lazy" />}</span>
                  <b>{clean(p.name)}</b>
                  <small>
                    {rs(p.price)}
                    {p.oldPrice > p.price && <s>{rs(p.oldPrice)}</s>}
                  </small>
                </button>
              ))}
              {!deals.length && <p className="sp-empty">Loading today's deals…</p>}
            </div>
          )}
        </div>
      </div>
    </>
  );

  const live = (
    <div className="sp-results" ref={listRef}>
      {products.length > 0 && (
        <div className="sp-group">
          {products.map((p, i) => {
            const k = idxOf("product", i);
            return <ProductRow key={p.id} p={p} active={active === k} onPick={() => openProduct(p)} onHover={() => setActive(k)} />;
          })}
        </div>
      )}

      {loading && !products.length && (
        <div className="sp-group">
          {[0, 1, 2].map((i) => (
            <div className="sp-row skeleton" key={i}>
              <span className="sp-row-img" />
              <span className="sp-row-text">
                <b />
                <small />
              </span>
            </div>
          ))}
        </div>
      )}

      {!loading && results && !products.length && (
        <p className="sp-empty">
          Vshop doesn't seem to carry <b>“{q}”</b> right now. Try another word, or ask the assistant.
        </p>
      )}

      {catMatches.length > 0 && (
        <div className="sp-group">
          <h6 className="sp-label">Categories</h6>
          {catMatches.map((c, i) => {
            const k = idxOf("category", i);
            return (
              <button
                type="button"
                key={c.kind + c.id}
                className={`sp-row ${active === k ? "active" : ""}`}
                onClick={() => openCategory(c)}
                onMouseMove={() => setActive(k)}
              >
                <span className="sp-row-img cat">
                  {c.image ? <img src={optimizeImg(c.image, 96)} alt="" /> : <PiSquaresFour />}
                </span>
                <span className="sp-row-text">
                  <b>{c.name}</b>
                  <small>{c.parent ? `in ${c.parent}` : "Category"}</small>
                </span>
              </button>
            );
          })}
        </div>
      )}

      <div className="sp-group">
        <button
          type="button"
          className={`sp-row sp-action ${active === idxOf("search") ? "active" : ""}`}
          onClick={() => runSearch(q)}
          onMouseMove={() => setActive(idxOf("search"))}
        >
          <span className="sp-row-img icon">
            <PiMagnifyingGlass />
          </span>
          <span className="sp-row-text">
            <b>Search “{q}”</b>
            <small>See every matching product</small>
          </span>
          <PiDotsThreeBold className="sp-row-more" />
        </button>
        <button
          type="button"
          className={`sp-row sp-action ${active === idxOf("ai") ? "active" : ""}`}
          onClick={() => askAI(q)}
          onMouseMove={() => setActive(idxOf("ai"))}
        >
          <span className="sp-row-img icon ai">
            <Sparkle size={22} />
          </span>
          <span className="sp-row-text">
            <b>Ask Vshop AI</b>
            <small>Compare, find deals or add to cart for “{q}”</small>
          </span>
        </button>
      </div>
    </div>
  );

  return createPortal(
    <div className="sp-overlay" onMouseDown={(e) => e.target === e.currentTarget && close()}>
      <div className="sp-dialog" role="dialog" aria-modal="true" aria-label="Search products">
        <div className="sp-top">
          <PiMagnifyingGlass className="sp-top-icon" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={onKeyDown}
            placeholder="Search products, or describe what you need…"
            maxLength={300}
            aria-label="Search products"
            enterKeyHint="search"
          />
          {loading && <span className="sp-spinner" aria-hidden="true" />}
          {query && (
            <button type="button" className="sp-clear" onClick={() => setQuery("")} aria-label="Clear search">
              Clear
            </button>
          )}
          <kbd className="sp-esc">Esc</kbd>
          <button type="button" className="sp-close" onClick={close} aria-label="Close search">
            <PiX />
          </button>
        </div>
        {q ? live : browse}
      </div>
    </div>,
    document.body
  );
};

export default SearchPalette;
