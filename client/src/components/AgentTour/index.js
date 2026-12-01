import { useCallback, useContext, useEffect, useRef, useState } from "react";
import { IoClose, IoArrowUp, IoBagOutline, IoCheckmarkCircle } from "react-icons/io5";
import { MyContext } from "../../context/MyContext";
import { Sparkle } from "../AgentChat";
import "./style.css";

const STEP_MS = 8000;

// Each step is a tiny scripted "video" of the chat drawer.
const STEPS = [
  {
    tone: "peach",
    badge: "New",
    title: "Shop by just asking",
    text: "Tell Vshop AI what you need in your own words. It searches the whole store and shows the best matches in seconds.",
    prompt: "Running shoes under Rs 3000",
    reply: "Here are 3 great picks under Rs 3000:",
    kind: "cards",
    items: [
      { emoji: "👟", name: "AirFlex Runner", price: "2,499", tone: "peach" },
      { emoji: "🏃", name: "Stride Pro 2", price: "2,899", tone: "lav" },
      { emoji: "👟", name: "CloudStep Lite", price: "1,999", tone: "mint" },
    ],
  },
  {
    tone: "lav",
    badge: "Agentic cart",
    title: "It fills your cart for you",
    text: "Ask it to add something and the agent finds the right product and puts it in your cart. No clicking around.",
    prompt: "Add the best rated headphones to my cart",
    reply: "Done! Added the top rated pair, rated 4.8.",
    kind: "cart",
    item: "Sonic Wave ANC Headphones",
  },
  {
    tone: "mint",
    badge: "Smart compare",
    title: "Compare in seconds",
    text: "Not sure which to pick? The agent lines up price, rating and discount side by side before you buy.",
    prompt: "Compare the top 3 phones",
    reply: "Here's how they stack up on rating:",
    kind: "compare",
    rows: [
      { name: "Nova X5", value: 96, label: "4.8 ★" },
      { name: "Pixelon 8", value: 88, label: "4.4 ★" },
      { name: "Galaxy Lite", value: 78, label: "3.9 ★" },
    ],
  },
  {
    tone: "pink",
    badge: "Gift finder",
    title: "Gift ideas, sorted",
    text: "Share a budget and who it's for. Vshop AI suggests thoughtful picks that are in stock and ready to ship.",
    prompt: "A gift for my sister under Rs 1500",
    reply: "She might love one of these:",
    kind: "cards",
    items: [
      { emoji: "💄", name: "Glow Kit", price: "1,299", tone: "pink" },
      { emoji: "📚", name: "Book Set", price: "899", tone: "peach" },
      { emoji: "🕯️", name: "Candle Trio", price: "749", tone: "lav" },
    ],
  },
];

// Phases: typing -> sent -> thinking -> answer
const useDemo = (step, playing) => {
  const [phase, setPhase] = useState("typing");
  const [typed, setTyped] = useState("");

  useEffect(() => {
    if (!playing) return;
    const timers = [];
    const prompt = step.prompt;
    setPhase("typing");
    setTyped("");

    const startAt = 500;
    for (let i = 1; i <= prompt.length; i++) {
      timers.push(setTimeout(() => setTyped(prompt.slice(0, i)), startAt + i * 42));
    }
    const sentAt = startAt + prompt.length * 42 + 450;
    timers.push(setTimeout(() => setPhase("sent"), sentAt));
    timers.push(setTimeout(() => setPhase("thinking"), sentAt + 350));
    timers.push(setTimeout(() => setPhase("answer"), sentAt + 1700));
    return () => timers.forEach(clearTimeout);
  }, [step, playing]);

  return { phase, typed };
};

const DemoAnswer = ({ step }) => {
  if (step.kind === "cart") {
    return (
      <>
        <p className="tm-ai-text">{step.reply}</p>
        <div className="tm-chip">
          <IoCheckmarkCircle /> Added to cart: <b>{step.item}</b>
        </div>
      </>
    );
  }
  if (step.kind === "compare") {
    return (
      <>
        <p className="tm-ai-text">{step.reply}</p>
        <div className="tm-compare">
          {step.rows.map((r, i) => (
            <div className="tm-row" key={r.name} style={{ animationDelay: `${i * 120}ms` }}>
              <span className="n">{r.name}</span>
              <span className="bar">
                <i style={{ "--w": `${r.value}%`, animationDelay: `${200 + i * 140}ms` }} />
              </span>
              <span className="v">{r.label}</span>
            </div>
          ))}
        </div>
      </>
    );
  }
  return (
    <>
      <p className="tm-ai-text">{step.reply}</p>
      <div className="tm-cards">
        {step.items.map((it, i) => (
          <div className="tm-card" key={it.name} style={{ animationDelay: `${i * 130}ms` }}>
            <div className={`tm-card-img ${it.tone}`}>{it.emoji}</div>
            <span className="nm">{it.name}</span>
            <span className="pr">Rs {it.price}</span>
            <span className="add">Add to cart</span>
          </div>
        ))}
      </div>
    </>
  );
};

// The mini chat window that plays inside the media area.
const DemoChat = ({ step, playing }) => {
  const { phase, typed } = useDemo(step, playing);
  const showUser = phase !== "typing";
  const cartCount = step.kind === "cart" && phase === "answer" ? 1 : 0;

  return (
    <div className={`tm-stage phase-${phase}`}>
      <div className="tm-window">
        <div className="tm-win-head">
          <Sparkle size={16} className={phase === "thinking" ? "spin" : ""} />
          <b>Vshop AI</b>
          <span className={`tm-cart ${cartCount ? "bump" : ""}`}>
            <IoBagOutline />
            {cartCount > 0 && <i>{cartCount}</i>}
          </span>
        </div>

        <div className="tm-thread">
          {showUser && <div className="tm-user">{step.prompt}</div>}
          {phase === "thinking" && (
            <div className="tm-ai">
              <Sparkle size={14} className="spin" />
              <div className="tm-shimmers">
                <span style={{ width: "90%" }} />
                <span style={{ width: "70%" }} />
              </div>
            </div>
          )}
          {phase === "answer" && (
            <div className="tm-ai">
              <Sparkle size={14} />
              <div className="tm-answer">
                <DemoAnswer step={step} />
              </div>
            </div>
          )}
        </div>

        <div className={`tm-input ${phase === "typing" ? "focus" : ""}`}>
          <span className="txt">
            {phase === "typing" ? typed : ""}
            {phase === "typing" && <span className="tm-caret" />}
            {phase !== "typing" && <span className="ph">Ask anything…</span>}
          </span>
          <span className={`tm-send ${phase === "typing" && typed.length === step.prompt.length ? "ready" : ""}`}>
            <IoArrowUp />
          </span>
        </div>
      </div>
    </div>
  );
};

const AgentTour = () => {
  const context = useContext(MyContext);
  const open = context.isTourOpen;
  const close = useCallback(() => context.setIsTourOpen(false), [context]);

  const [index, setIndex] = useState(0);
  const [mounted, setMounted] = useState(false);
  const timer = useRef(null);
  const step = STEPS[index];

  // Keep it mounted through the exit animation.
  useEffect(() => {
    if (open) {
      setIndex(0);
      setMounted(true);
      document.body.classList.add("tm-lock");
    } else {
      document.body.classList.remove("tm-lock");
      const t = setTimeout(() => setMounted(false), 350);
      return () => clearTimeout(t);
    }
  }, [open]);

  // Auto-advance like stories; stop on the last step.
  useEffect(() => {
    if (!open) return;
    clearTimeout(timer.current);
    if (index < STEPS.length - 1) {
      timer.current = setTimeout(() => setIndex((i) => i + 1), STEP_MS);
    }
    return () => clearTimeout(timer.current);
  }, [index, open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e) => {
      if (e.key === "Escape") close();
      if (e.key === "ArrowRight") setIndex((i) => Math.min(STEPS.length - 1, i + 1));
      if (e.key === "ArrowLeft") setIndex((i) => Math.max(0, i - 1));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, close]);

  if (!mounted) return null;

  const last = index === STEPS.length - 1;
  // Drops the example into the chat input without sending it.
  const tryIt = () => {
    context.setIsTourOpen(false);
    setTimeout(() => context.draftAgent(step.prompt), 250);
  };

  return (
    <div className={`tm-overlay ${open ? "open" : ""}`} onClick={close} role="dialog" aria-modal="true" aria-label="Vshop AI tour">
      <div className="tm-modal" onClick={(e) => e.stopPropagation()}>
        <div className={`tm-media tone-${step.tone}`}>
          <span className="tm-grain" />
          <button className="tm-close" onClick={close} aria-label="Close tour">
            <IoClose />
          </button>
          <DemoChat step={step} playing={open} key={index} />
        </div>

        <div className="tm-body">
          <div className="tm-progress">
            {STEPS.map((s, i) => (
              <button
                key={s.title}
                className={`seg ${i < index ? "done" : ""} ${i === index ? "active" : ""}`}
                onClick={() => setIndex(i)}
                aria-label={`Step ${i + 1}: ${s.title}`}
              >
                <i style={i === index && !last ? { animationDuration: `${STEP_MS}ms` } : undefined} key={`${i}-${index}`} />
              </button>
            ))}
          </div>

          <div className="tm-copy" key={index}>
            <div className="tm-title-row">
              <h3>{step.title}</h3>
              <span className={`tm-badge tone-${step.tone}`}>{step.badge}</span>
            </div>
            <p>{step.text}</p>
          </div>

          {/* "Try it now" only appears once the shopper has seen every step. */}
          <div className="tm-buttons">
            {last ? (
              <>
                <button className="tm-primary" onClick={tryIt}>
                  <Sparkle size={16} /> Try it now
                </button>
                <button className="tm-secondary" onClick={close}>Maybe later</button>
              </>
            ) : (
              <>
                <button className="tm-primary" onClick={() => setIndex(index + 1)}>Next</button>
                <button className="tm-secondary" onClick={close}>Skip tour</button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default AgentTour;
