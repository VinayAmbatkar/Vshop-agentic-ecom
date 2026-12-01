import { useContext, useEffect, useId, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import Rating from "@mui/material/Rating";
import {
  PiArrowClockwise,
  PiArrowRight,
  PiArrowUpBold,
  PiBrain,
  PiCaretLeftBold,
  PiCaretRightBold,
  PiCheckBold,
  PiCheckCircleFill,
  PiDatabase,
  PiListMagnifyingGlass,
  PiMagnifyingGlass,
  PiMinusCircleFill,
  PiPenNib,
  PiScales,
  PiShoppingCartSimple,
  PiSortAscending,
  PiTag,
  PiX,
} from "react-icons/pi";
import { Mascot } from "page-mascot";
import { MyContext } from "../../context/MyContext";
import { postData } from "../../services/api";
import { optimizeImg } from "../../utils/image";
import { GithubButton, withCreatorName } from "../Creator";
import "./style.css";

const STORAGE_KEY = "vshop_agent_chat";

// What the agent can do: chips that float around the mascot on the welcome screen.
const CAPABILITIES = [
  { icon: PiMagnifyingGlass, tone: "blue", title: "Finds by meaning", prompt: "A phone with a good camera under 20000" },
  { icon: PiScales, tone: "violet", title: "Compares", prompt: "Compare Nothing Phone 1 and Motorola G85" },
  { icon: PiTag, tone: "rose", title: "Spots deals", prompt: "Is the padded jacket a good deal?" },
  { icon: PiShoppingCartSimple, tone: "green", title: "Fills your cart", prompt: "Add the best rated spiritual book to my cart" },
];

// What Postbot says in its speech bubble, and what it says back when poked.
const BOT_TIPS = [
  "I search by meaning, so describe it like you'd tell a friend.",
  "Give me a budget and I'll stick to it.",
  "Tap a bubble around me to see what I can do.",
  "I can compare products and spot a real deal.",
  "Ask me to add something and I'll fill your cart.",
];
const BOT_POKES = [
  "Hey, that tickles.",
  "Boop received. Now, what are we buying?",
  "Careful, I'm carrying parcels.",
  "Okay okay, I'm awake.",
  "Whoa, my head is spinning.",
];

// Postbot: a cursor-following mascot (page-mascot sprite sheets in public/mascots).
const MascotStage = ({ onAsk }) => {
  const [line, setLine] = useState("I'm Postbot, your shopping agent. Go on, poke me.");
  const [lineKey, setLineKey] = useState(0);
  const tipRef = useRef(0);
  const pokesRef = useRef(0);
  const pausedUntil = useRef(0);

  const say = (text) => {
    setLine(text);
    setLineKey((k) => k + 1);
  };

  useEffect(() => {
    const id = setInterval(() => {
      if (Date.now() < pausedUntil.current) return;
      say(BOT_TIPS[tipRef.current++ % BOT_TIPS.length]);
    }, 4200);
    return () => clearInterval(id);
  }, []);

  const poke = () => {
    pausedUntil.current = Date.now() + 3500;
    say(BOT_POKES[pokesRef.current++ % BOT_POKES.length]);
  };

  return (
    <div className="vs-stage">
      <div className="vs-stage-scene">
        {CAPABILITIES.map((c, i) => {
          const Icon = c.icon;
          return (
            <button
              key={c.title}
              className={`vs-orbit vs-orbit-${i} ${c.tone}`}
              onClick={() => onAsk(c.prompt)}
              title={`Try: ${c.prompt}`}
            >
              <span className="vs-orbit-icon">
                <Icon />
              </span>
              {c.title}
            </button>
          );
        })}
        <div className="vs-bot" onClickCapture={poke}>
          <div className="vs-bot-float">
            <Mascot
              directions="/mascots/postbot-directions.webp"
              reactions="/mascots/postbot-reactions.webp"
              size={136}
              label="Postbot, the Vshop AI shopping agent. Click to poke."
            />
          </div>
          <span className="vs-bot-shadow" />
        </div>
      </div>
      <div className="vs-speech" aria-live="polite">
        <span key={lineKey}>{line}</span>
      </div>
    </div>
  );
};

// Rotates through the input placeholder, typed out character by character.
const TYPING_PROMPTS = [
  "Spiritual books under 200…",
  "Cold drinks for a party under 100…",
  "A phone with a great camera…",
  "Is the padded jacket a good deal?",
  "Healthy snacks for the office…",
  "Best rated electronics under 20000…",
  "What's in my cart?",
];

// Shown while the agent works: the real pipeline, step by step.
const AGENT_STEPS = [
  { icon: PiBrain, label: "Understanding your request" },
  { icon: PiListMagnifyingGlass, label: "Searching the catalogue by meaning" },
  { icon: PiSortAscending, label: "Ranking the best matches" },
  { icon: PiPenNib, label: "Writing the answer" },
];
const STEP_AT_MS = [0, 650, 1500, 2400];

const prefersReducedMotion = () =>
  typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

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

// Types a prompt, holds it, deletes it, then moves to the next one.
const useTypingPrompts = (prompts, active) => {
  const [text, setText] = useState("");
  useEffect(() => {
    if (!active) return;
    if (prefersReducedMotion()) {
      let i = 0;
      setText(prompts[0]);
      const id = setInterval(() => setText(prompts[(i = (i + 1) % prompts.length)]), 3000);
      return () => clearInterval(id);
    }
    let i = 0;
    let pos = 0;
    let deleting = false;
    let timer;
    const tick = () => {
      const full = prompts[i];
      if (!deleting) {
        pos += 1;
        setText(full.slice(0, pos));
        if (pos >= full.length) {
          deleting = true;
          timer = setTimeout(tick, 1700);
          return;
        }
        timer = setTimeout(tick, 42 + Math.random() * 40);
      } else {
        pos -= 1;
        setText(full.slice(0, pos));
        if (pos <= 0) {
          deleting = false;
          i = (i + 1) % prompts.length;
          timer = setTimeout(tick, 380);
          return;
        }
        timer = setTimeout(tick, 18);
      }
    };
    timer = setTimeout(tick, 500);
    return () => clearTimeout(timer);
  }, [prompts, active]);
  return text;
};

// Suggested next questions, based on what the last reply showed.
const followUpsFor = (msg) => {
  if (msg.error) return ["Try again"];
  const p = msg.products || [];
  const short = (s) => String(s).trim().split(/\s+/).slice(0, 4).join(" ");
  if (p.length >= 2) {
    return [
      `Compare ${short(p[0].name)} and ${short(p[1].name)}`,
      `Cheaper options than ${short(p[0].name)}`,
      "Add the best rated one to my cart",
    ];
  }
  if (p.length === 1) {
    return [`Tell me more about ${short(p[0].name)}`, `Similar to ${short(p[0].name)}`, `Add ${short(p[0].name)} to my cart`];
  }
  if (msg.actions?.length) return ["What's in my cart now?", "Suggest something to go with it"];
  return ["Show me today's best deals", "Gift ideas under 500"];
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
        {product.discount > 0 && <span className="vs-pcard-badge">{product.discount}% off</span>}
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
            <PiCheckBold /> In cart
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

// Horizontal product rail with prev/next buttons that show only when there is
// more to scroll to in that direction.
const CardRail = ({ products }) => {
  const railRef = useRef(null);
  const [edge, setEdge] = useState({ start: true, end: true });

  const measure = () => {
    const el = railRef.current;
    if (!el) return;
    setEdge({ start: el.scrollLeft <= 4, end: el.scrollLeft + el.clientWidth >= el.scrollWidth - 4 });
  };

  useEffect(() => {
    measure();
    const el = railRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [products.length]);

  const page = (dir) => {
    const el = railRef.current;
    if (!el) return;
    el.scrollBy({ left: dir * Math.max(el.clientWidth * 0.8, 176), behavior: prefersReducedMotion() ? "auto" : "smooth" });
  };

  return (
    <div className="vs-rail">
      <div className="vs-cards" ref={railRef} onScroll={measure}>
        {products.map((p, i) => (
          <AgentProductCard product={p} index={i} key={p.id} />
        ))}
      </div>
      <button
        type="button"
        className={`vs-rail-btn prev ${edge.start ? "off" : ""}`}
        onClick={() => page(-1)}
        aria-label="Previous products"
        tabIndex={edge.start ? -1 : 0}
      >
        <PiCaretLeftBold />
      </button>
      <button
        type="button"
        className={`vs-rail-btn next ${edge.end ? "off" : ""}`}
        onClick={() => page(1)}
        aria-label="More products"
        tabIndex={edge.end ? -1 : 0}
      >
        <PiCaretRightBold />
      </button>
    </div>
  );
};

const ActionChip = ({ action }) => (
  <div className={`vs-action ${action.type}`}>
    {action.type === "added_to_cart" ? <PiCheckCircleFill /> : <PiMinusCircleFill />}
    <span>
      {action.type === "added_to_cart" ? "Added to cart" : "Removed from cart"}: <b>{action.name}</b>
      {action.quantity > 1 ? ` × ${action.quantity}` : ""}
    </span>
  </div>
);

const AssistantMessage = ({ msg, animate, onTyped, onProgress, followUps, onFollowUp }) => {
  const [revealed, setRevealed] = useState(!animate);
  const { shown, typing } = useTypewriter(msg.content, animate, () => {
    setRevealed(true);
    onTyped && onTyped();
  });

  useEffect(() => {
    onProgress && onProgress();
  }, [shown, revealed, onProgress]);

  const count = msg.products?.length || 0;

  return (
    <div className="vs-msg ai">
      <div className="vs-avatar">
        <Sparkle size={20} className={typing ? "spin" : ""} />
      </div>
      <div className="vs-msg-body">
        <span className="vs-msg-name">Vshop AI</span>
        <div className={`vs-text ${msg.error ? "error" : ""}`}>
          {typing ? shown : withCreatorName(shown)}
          {typing && <span className="vs-caret" />}
        </div>
        {revealed && msg.about && (
          <div className="vs-about">
            <GithubButton />
          </div>
        )}
        {revealed && count > 0 && (
          <div className="vs-grounded">
            <PiDatabase />
            Based on {count} product{count > 1 ? "s" : ""} from the catalogue
          </div>
        )}
        {revealed && msg.actions?.length > 0 && (
          <div className="vs-actions">
            {msg.actions.map((a, i) => (
              <ActionChip action={a} key={i} />
            ))}
          </div>
        )}
        {revealed && count > 0 && <CardRail products={msg.products} />}
        {revealed && followUps?.length > 0 && (
          <div className="vs-followups">
            {followUps.map((f, i) => (
              <button key={f} onClick={() => onFollowUp(f)} style={{ animationDelay: `${i * 60}ms` }}>
                <PiArrowRight />
                {f}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

// Live view of the agent pipeline while a reply is on its way.
const AgentSteps = () => {
  const [step, setStep] = useState(0);
  useEffect(() => {
    const timers = STEP_AT_MS.slice(1).map((ms, i) => setTimeout(() => setStep(i + 1), ms));
    return () => timers.forEach(clearTimeout);
  }, []);

  return (
    <div className="vs-msg ai">
      <div className="vs-avatar">
        <Sparkle size={20} className="spin pulse" />
      </div>
      <div className="vs-msg-body">
        <span className="vs-msg-name">Vshop AI is working</span>
        <ol className="vs-steps" aria-live="polite">
          {AGENT_STEPS.map((s, i) => {
            const Icon = s.icon;
            const state = i < step ? "done" : i === step ? "active" : "todo";
            return (
              <li key={s.label} className={`vs-step ${state}`}>
                <span className="vs-step-dot">{state === "done" ? <PiCheckBold /> : <Icon />}</span>
                <span className="vs-step-label">{s.label}</span>
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
};

// Quick actions offered when "Ask AI" is opened on a product. The product id is
// included so the agent can call find_similar / get_product_details on it.
const PRODUCT_ACTIONS = [
  { label: "Tell me about it", prompt: (p) => `Tell me about "${p.name}" (product id ${p.id}). Who is it for and what stands out?` },
  { label: "Cheaper alternatives", prompt: (p) => `Find cheaper alternatives to "${p.name}" (product id ${p.id}).` },
  { label: "Similar products", prompt: (p) => `Show me products similar to "${p.name}" (product id ${p.id}).` },
  { label: "Is it a good deal?", prompt: (p) => `Is "${p.name}" (product id ${p.id}) at Rs ${p.price} a good deal compared with similar products?` },
  { label: "Compare", prompt: (p) => `Compare "${p.name}" (product id ${p.id}) with the 2 most similar products on price, rating and discount.` },
];

const ProductFocus = ({ product, onAsk, onClose, disabled }) => (
  <div className="vs-focus">
    <div className="vs-focus-head">
      {product.image && <img src={optimizeImg(product.image, 120)} alt="" />}
      <div className="vs-focus-info">
        <span className="vs-focus-label">Asking about</span>
        <b title={product.name}>{product.name}</b>
        {product.price != null && <span className="vs-focus-price">Rs {Number(product.price).toLocaleString("en-IN")}</span>}
      </div>
      <button className="vs-focus-x" onClick={onClose} aria-label="Stop asking about this product">
        <PiX />
      </button>
    </div>
    <div className="vs-focus-chips">
      {PRODUCT_ACTIONS.map((a) => (
        <button key={a.label} onClick={() => onAsk(a.prompt(product))} disabled={disabled}>
          {a.label}
        </button>
      ))}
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
  // True while a drafted prompt (from the tour) waits for the shopper to press send.
  const [nudgeSend, setNudgeSend] = useState(false);

  const scrollRef = useRef(null);
  const inputRef = useRef(null);

  const firstName = useMemo(() => {
    const name = context.user?.name || "";
    return name.split(" ")[0] || "there";
  }, [context.user]);

  // The typing prompts only play on the empty welcome screen; once a chat has
  // started the input shows a plain follow-up hint instead.
  const empty = messages.length === 0 && !loading;
  const typedPrompt = useTypingPrompts(TYPING_PROMPTS, open && empty && !input);
  const placeholder = context.agentProduct?.id
    ? "Ask anything about this product…"
    : empty
    ? typedPrompt
    : "Ask a follow up…";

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

  // A draft from the tour: type it into the input and point at the send button.
  useEffect(() => {
    if (open && context.agentDraft) {
      const draft = context.agentDraft;
      context.setAgentDraft("");
      setInput(draft);
      setNudgeSend(true);
      setTimeout(() => {
        const el = inputRef.current;
        if (el) {
          el.focus();
          el.setSelectionRange(draft.length, draft.length);
        }
      }, 400);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, context.agentDraft]);

  // A prompt queued from elsewhere (e.g. "Help me choose" on the search page).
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
    setNudgeSend(false);

    const userMsg = { id: Date.now() + "u", role: "user", content: text };
    const history = messages.map((m) => ({ role: m.role, content: m.content }));
    setMessages((m) => [...m, userMsg]);
    setLoading(true);

    const user = JSON.parse(localStorage.getItem("user") || "null");
    const res = await postData("/api/agent/chat", {
      message: text,
      history,
      userName: user?.name || "",
    });

    const ok = res && typeof res.reply === "string";
    const aiMsg = {
      id: Date.now() + "a",
      role: "assistant",
      content: ok ? res.reply : res?.msg || "I couldn't reach the store right now. Please try again.",
      products: ok ? res.products || [] : [],
      actions: ok ? res.actions || [] : [],
      about: ok && res.about ? true : undefined,
      error: !ok,
      retry: ok ? undefined : text,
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

  const lastAiId = [...messages].reverse().find((m) => m.role === "assistant")?.id;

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
        <header className="vs-head">
          <div className="vs-head-title">
            <span className="vs-head-mark">
              <Sparkle size={24} className={loading ? "spin" : ""} />
            </span>
            <div>
              <h4>Vshop AI</h4>
              <span className="vs-status">
                <i className={loading ? "busy" : ""} />
                {loading ? "Working on it" : "Online · searches by meaning"}
              </span>
            </div>
          </div>
          <div className="vs-head-actions">
            {messages.length > 0 && (
              <button onClick={reset} title="New chat" aria-label="New chat">
                <PiArrowClockwise />
              </button>
            )}
            <button onClick={() => context.setIsAgentOpen(false)} title="Close" aria-label="Close">
              <PiX />
            </button>
          </div>
        </header>

        <div className="vs-scroll" ref={scrollRef}>
          {empty ? (
            <div className="vs-welcome">
              <MascotStage onAsk={send} />

              <h2 className="vs-hello">
                <span className="vs-hello-name">Hi {firstName},</span>
                <span className="vs-hello-q">what are we shopping for today?</span>
              </h2>

              <button
                className="vs-tourlink"
                onClick={() => {
                  context.setIsAgentOpen(false);
                  context.setIsTourOpen(true);
                }}
              >
                New here? Take the 30 second tour <PiArrowRight />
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
                    followUps={m.id === lastAiId && !loading ? followUpsFor(m) : null}
                    onFollowUp={(f) => send(f === "Try again" && m.retry ? m.retry : f)}
                  />
                )
              )}
              {loading && <AgentSteps />}
            </div>
          )}
        </div>

        {context.agentProduct?.id && (
          <ProductFocus
            product={context.agentProduct}
            disabled={loading}
            onAsk={(prompt) => send(prompt)}
            onClose={() => context.setAgentProduct(null)}
          />
        )}

        <form className="vs-inputbar" onSubmit={onSubmit}>
          <div className={`vs-input ${input ? "has" : ""}`}>
            <input
              ref={inputRef}
              value={input}
              onChange={(e) => {
                setInput(e.target.value);
                if (!e.target.value) setNudgeSend(false);
              }}
              aria-label="Message Vshop AI"
              maxLength={2000}
            />
            {!input && (
              <span className="vs-ph" aria-hidden="true">
                {placeholder}
                {empty && !context.agentProduct?.id && <span className="vs-ph-caret" />}
              </span>
            )}
            <button
              type="submit"
              className={nudgeSend && input.trim() ? "nudge" : ""}
              disabled={!input.trim() || loading}
              aria-label="Send"
            >
              <PiArrowUpBold />
              {nudgeSend && input.trim() && <span className="vs-send-hint">Tap to send</span>}
            </button>
          </div>
          <p className="vs-disclaimer">
            <kbd>Enter</kbd> to send · Vshop AI can make mistakes, so check prices before you buy.
          </p>
        </form>
      </aside>
    </>
  );
};

export default AgentChat;
