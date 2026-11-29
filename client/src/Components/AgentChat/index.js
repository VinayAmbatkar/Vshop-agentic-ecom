import { useContext, useEffect, useId, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import Rating from "@mui/material/Rating";
import { IoClose, IoArrowUp, IoRefresh } from "react-icons/io5";
import { IoBagCheckOutline, IoBagRemoveOutline } from "react-icons/io5";
import { MyContext } from "../../App";
import { postData } from "../../utils/api";
import { optimizeImg } from "../../utils/image";
import "./style.css";

const STORAGE_KEY = "vshop_agent_chat";

const SUGGESTIONS = [
  { icon: "👟", text: "Find running shoes under Rs 3000" },
  { icon: "📱", text: "Show me the best rated phones" },
  { icon: "🛒", text: "What's in my cart?" },
  { icon: "🎁", text: "Suggest a gift for my sister" },
];

// Vshop AI mark: a shopping bag with a friendly face.
// While the agent works ("spin"), the bag bobs and the eyes blink.
export const Sparkle = ({ size = 22, className = "" }) => {
  const id = useId().replace(/:/g, "");
  return (
    <svg
      className={`vs-sparkle ${className}`}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={`vsBag${id}`} x1="3" y1="4" x2="21" y2="22" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#7b5cd6" />
          <stop offset="0.55" stopColor="#c45fb4" />
          <stop offset="1" stopColor="#ee8a5a" />
        </linearGradient>
      </defs>
      <g className="vs-bag">
        <path
          d="M8.6 9V6.6a3.4 3.4 0 0 1 6.8 0V9"
          fill="none"
          stroke={`url(#vsBag${id})`}
          strokeWidth="1.9"
          strokeLinecap="round"
        />
        <path
          fill={`url(#vsBag${id})`}
          d="M5.6 7.6h12.8a2 2 0 0 1 2 1.8l.9 10a2.4 2.4 0 0 1-2.4 2.6H5.1a2.4 2.4 0 0 1-2.4-2.6l.9-10a2 2 0 0 1 2-1.8z"
        />
        <g className="vs-eyes" fill="#fff">
          <circle cx="9.4" cy="13.4" r="1.25" />
          <circle cx="14.6" cy="13.4" r="1.25" />
        </g>
        <path d="M9.6 16.6c1.3 1.2 3.5 1.2 4.8 0" fill="none" stroke="#fff" strokeWidth="1.5" strokeLinecap="round" />
      </g>
    </svg>
  );
};

// Reveals `text` progressively, like a model streaming tokens.
const useTypewriter = (text, enabled, onDone) => {
  const [count, setCount] = useState(enabled ? 0 : text.length);
  const doneRef = useRef(onDone);
  doneRef.current = onDone;

  useEffect(() => {
    if (!enabled) {
      setCount(text.length);
      return;
    }
    setCount(0);
    // Longer replies type faster so nothing takes more than ~2.5s.
    const step = Math.max(1, Math.ceil(text.length / 160));
    const id = setInterval(() => {
      setCount((c) => {
        const next = Math.min(text.length, c + step);
        if (next >= text.length) {
          clearInterval(id);
          setTimeout(() => doneRef.current && doneRef.current(), 0);
        }
        return next;
      });
    }, 16);
    return () => clearInterval(id);
  }, [text, enabled]);

  return { shown: text.slice(0, count), typing: count < text.length };
};

const AgentProductCard = ({ product, index }) => {
  const context = useContext(MyContext);
  const [state, setState] = useState("idle");

  const inCart = context.cartData?.some((c) => c.productId === product.id);

  const add = () => {
    const user = JSON.parse(localStorage.getItem("user") || "null");
    if (!user?.userId) {
      context.setAlertBox({ open: true, error: true, msg: "Please sign in to add items to your cart" });
      return;
    }
    setState("adding");
    context.addToCart({
      productTitle: product.name,
      image: product.image,
      rating: product.rating,
      price: product.price,
      quantity: 1,
      subTotal: product.price,
      productId: product.id,
      countInStock: product.countInStock,
      userId: user.userId,
    });
    setTimeout(() => setState("idle"), 1200);
  };

  return (
    <div className="vs-pcard" style={{ animationDelay: `${index * 70}ms` }}>
      <Link to={`/product/${product.id}`} className="vs-pcard-img">
        {product.discount > 0 && <span className="vs-pcard-badge">-{product.discount}%</span>}
        <img src={optimizeImg(product.image, 300)} alt={product.name} loading="lazy" />
      </Link>
      <div className="vs-pcard-body">
        {product.brand && <span className="vs-pcard-brand">{product.brand}</span>}
        <Link to={`/product/${product.id}`} className="vs-pcard-name" title={product.name}>
          {product.name}
        </Link>
        <Rating value={Number(product.rating) || 0} precision={0.5} size="small" readOnly />
        <div className="vs-pcard-price">
          <span className="now">Rs {Number(product.price).toLocaleString("en-IN")}</span>
          {product.oldPrice > product.price && (
            <span className="was">Rs {Number(product.oldPrice).toLocaleString("en-IN")}</span>
          )}
        </div>
        {product.countInStock < 1 ? (
          <button className="vs-pcard-btn" disabled>Out of stock</button>
        ) : inCart ? (
          <Link to="/cart" className="vs-pcard-btn done">
            <IoBagCheckOutline /> In cart
          </Link>
        ) : (
          <button className="vs-pcard-btn" onClick={add} disabled={state === "adding"}>
            {state === "adding" ? "Adding…" : "Add to cart"}
          </button>
        )}
      </div>
    </div>
  );
};

const ActionChip = ({ action }) => (
  <div className={`vs-action ${action.type}`}>
    {action.type === "added_to_cart" ? <IoBagCheckOutline /> : <IoBagRemoveOutline />}
    <span>
      {action.type === "added_to_cart" ? "Added to cart" : "Removed from cart"}: <b>{action.name}</b>
      {action.quantity > 1 ? ` × ${action.quantity}` : ""}
    </span>
  </div>
);

const AssistantMessage = ({ msg, animate, onTyped, onProgress }) => {
  const [revealed, setRevealed] = useState(!animate);
  const { shown, typing } = useTypewriter(msg.content, animate, () => {
    setRevealed(true);
    onTyped && onTyped();
  });

  useEffect(() => {
    onProgress && onProgress();
  }, [shown, revealed, onProgress]);

  return (
    <div className="vs-msg ai">
      <div className="vs-avatar">
        <Sparkle size={20} className={typing ? "spin" : ""} />
      </div>
      <div className="vs-msg-body">
        <div className={`vs-text ${msg.error ? "error" : ""}`}>
          {shown}
          {typing && <span className="vs-caret" />}
        </div>
        {revealed && msg.actions?.length > 0 && (
          <div className="vs-actions">
            {msg.actions.map((a, i) => (
              <ActionChip action={a} key={i} />
            ))}
          </div>
        )}
        {revealed && msg.products?.length > 0 && (
          <div className="vs-cards">
            {msg.products.map((p, i) => (
              <AgentProductCard product={p} index={i} key={p.id} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

const Thinking = () => (
  <div className="vs-msg ai">
    <div className="vs-avatar">
      <Sparkle size={20} className="spin pulse" />
    </div>
    <div className="vs-msg-body vs-thinking" aria-label="Thinking">
      <div className="vs-shimmer" style={{ width: "92%" }} />
      <div className="vs-shimmer" style={{ width: "100%" }} />
      <div className="vs-shimmer" style={{ width: "64%" }} />
    </div>
  </div>
);

const loadHistory = () => {
  try {
    const saved = JSON.parse(sessionStorage.getItem(STORAGE_KEY) || "[]");
    return Array.isArray(saved) ? saved : [];
  } catch {
    return [];
  }
};

const AgentChat = () => {
  const context = useContext(MyContext);
  const open = context.isAgentOpen;

  const [messages, setMessages] = useState(loadHistory);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [animateId, setAnimateId] = useState(null);

  const scrollRef = useRef(null);
  const inputRef = useRef(null);

  const firstName = useMemo(() => {
    const name = context.user?.name || "";
    return name.split(" ")[0] || "there";
  }, [context.user]);

  useEffect(() => {
    try {
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify(messages.slice(-30)));
    } catch {
      /* storage unavailable */
    }
  }, [messages]);

  const scrollDown = useRef(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }).current;

  useEffect(() => {
    scrollDown();
  }, [messages, loading, scrollDown]);

  const setOpen = context.setIsAgentOpen;
  useEffect(() => {
    if (!open) {
      document.body.classList.remove("vs-agent-open");
      return;
    }
    document.body.classList.add("vs-agent-open");
    const t = setTimeout(() => inputRef.current?.focus(), 350);
    const onKey = (e) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => {
      clearTimeout(t);
      window.removeEventListener("keydown", onKey);
    };
  }, [open, setOpen]);

  // A prompt queued from elsewhere (e.g. "Ask AI" on a product card).
  useEffect(() => {
    if (open && context.agentPrompt) {
      const p = context.agentPrompt;
      context.setAgentPrompt("");
      send(p);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, context.agentPrompt]);

  const send = async (raw) => {
    const text = (raw ?? input).trim();
    if (!text || loading) return;
    setInput("");

    const userMsg = { id: Date.now() + "u", role: "user", content: text };
    const history = messages.map((m) => ({ role: m.role, content: m.content }));
    setMessages((m) => [...m, userMsg]);
    setLoading(true);

    const user = JSON.parse(localStorage.getItem("user") || "null");
    const res = await postData("/api/agent/chat", {
      message: text,
      history,
      userId: user?.userId || "",
      userName: user?.name || "",
    });

    const ok = res && typeof res.reply === "string";
    const aiMsg = {
      id: Date.now() + "a",
      role: "assistant",
      content: ok ? res.reply : res?.msg || "I couldn't reach the store right now. Please try again.",
      products: ok ? res.products || [] : [],
      actions: ok ? res.actions || [] : [],
      error: !ok,
    };
    setLoading(false);
    setAnimateId(aiMsg.id);
    setMessages((m) => [...m, aiMsg]);

    if (ok && res.actions?.length) context.getCartData();
  };

  const onSubmit = (e) => {
    e.preventDefault();
    send();
  };

  const reset = () => {
    setMessages([]);
    setAnimateId(null);
  };

  const empty = messages.length === 0 && !loading;

  return (
    <>
      <button
        className={`vs-fab ${open ? "hide" : ""}`}
        onClick={() => context.setIsAgentOpen(true)}
        aria-label="Open Vshop AI assistant"
      >
        <span className="vs-fab-glow" />
        <span className="vs-fab-inner">
          <Sparkle size={22} />
          <span className="vs-fab-label">Ask Vshop AI</span>
        </span>
      </button>

      <div
        className={`vs-backdrop ${open ? "open" : ""}`}
        onClick={() => context.setIsAgentOpen(false)}
      />

      <aside className={`vs-drawer ${open ? "open" : ""} ${loading ? "busy" : ""}`} aria-hidden={!open}>
        <div className="vs-bloom" />

        <header className="vs-head">
          <div className="vs-head-title">
            <Sparkle size={24} className={loading ? "spin" : ""} />
            <div>
              <h4>Vshop AI</h4>
              <span>Your shopping agent</span>
            </div>
          </div>
          <div className="vs-head-actions">
            {messages.length > 0 && (
              <button onClick={reset} title="New chat" aria-label="New chat">
                <IoRefresh />
              </button>
            )}
            <button onClick={() => context.setIsAgentOpen(false)} title="Close" aria-label="Close">
              <IoClose />
            </button>
          </div>
        </header>

        <div className="vs-scroll" ref={scrollRef}>
          {empty ? (
            <div className="vs-welcome">
              <h2 className="vs-hello">
                <span>Hello, {firstName}</span>
              </h2>
              <p className="vs-sub">What can I find for you today?</p>
              <div className="vs-suggest">
                {SUGGESTIONS.map((s, i) => (
                  <button
                    key={s.text}
                    onClick={() => send(s.text)}
                    style={{ animationDelay: `${300 + i * 80}ms` }}
                  >
                    <span className="ico">{s.icon}</span>
                    {s.text}
                  </button>
                ))}
              </div>
              <button
                className="vs-tourlink"
                onClick={() => {
                  context.setIsAgentOpen(false);
                  context.setIsTourOpen(true);
                }}
              >
                New here? Take the 30-second tour →
              </button>
            </div>
          ) : (
            <div className="vs-thread">
              {messages.map((m) =>
                m.role === "user" ? (
                  <div className="vs-msg user" key={m.id}>
                    <div className="vs-bubble">{m.content}</div>
                  </div>
                ) : (
                  <AssistantMessage
                    key={m.id}
                    msg={m}
                    animate={m.id === animateId}
                    onTyped={() => setAnimateId(null)}
                    onProgress={scrollDown}
                  />
                )
              )}
              {loading && <Thinking />}
            </div>
          )}
        </div>

        <form className="vs-inputbar" onSubmit={onSubmit}>
          <div className={`vs-input ${input ? "has" : ""}`}>
            <input
              ref={inputRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask about products, deals or your cart…"
              maxLength={2000}
            />
            <button type="submit" disabled={!input.trim() || loading} aria-label="Send">
              <IoArrowUp />
            </button>
          </div>
          <p className="vs-disclaimer">Vshop AI can make mistakes. Check prices before you buy.</p>
        </form>
      </aside>
    </>
  );
};

export default AgentChat;
