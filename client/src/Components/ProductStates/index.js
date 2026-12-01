import "./style.css";

// Placeholder cards shaped like ProductItem, shown while a product row loads.
export const ProductSkeletonRow = ({ count = 4 }) => (
  <div className="psk-row" aria-busy="true" aria-label="Loading products">
    {Array.from({ length: count }).map((_, i) => (
      <div className="psk-card" key={i} style={{ animationDelay: `${i * 80}ms` }}>
        <div className="psk-img psk-shine" />
        <div className="psk-body">
          <span className="psk-line psk-shine" style={{ width: "80%" }} />
          <span className="psk-line psk-shine small" style={{ width: "40%" }} />
          <span className="psk-stars psk-shine" />
          <span className="psk-line psk-shine price" style={{ width: "55%" }} />
        </div>
      </div>
    ))}
  </div>
);

// Shown when a row comes back empty (e.g. a location with no stock).
// The bag character searches left and right with its magnifier, blinks,
// and question marks float up around it.
export const NoProducts = ({ title = "No products found", text, actionLabel, onAction, compact = false }) => (
  <div className={`np-wrap ${compact ? "compact" : ""}`} role="status">
    <div className="np-stage" aria-hidden="true">
      <span className="np-q q1">?</span>
      <span className="np-q q2">?</span>
      <span className="np-q q3">?</span>
      <svg className="np-bot" viewBox="0 0 160 160" width="140" height="140">
        <defs>
          <linearGradient id="npBag" x1="30" y1="40" x2="130" y2="150" gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor="#7b5cd6" />
            <stop offset="0.55" stopColor="#c45fb4" />
            <stop offset="1" stopColor="#ee8a5a" />
          </linearGradient>
        </defs>
        <ellipse className="np-shadow" cx="80" cy="148" rx="40" ry="6" fill="rgba(31,31,31,0.12)" />
        <g className="np-body">
          {/* handle */}
          <path d="M58 58V46a22 22 0 0 1 44 0v12" fill="none" stroke="url(#npBag)" strokeWidth="8" strokeLinecap="round" />
          {/* bag */}
          <path fill="url(#npBag)" d="M40 54h80a10 10 0 0 1 10 9.2l5 62A12 12 0 0 1 123 138H37a12 12 0 0 1-12-12.8l5-62A10 10 0 0 1 40 54z" />
          {/* face */}
          <g className="np-eyes">
            <g className="np-eye">
              <circle cx="64" cy="88" r="9" fill="#fff" />
              <circle className="np-pupil" cx="64" cy="89" r="4.5" fill="#1f1f1f" />
            </g>
            <g className="np-eye">
              <circle cx="96" cy="88" r="9" fill="#fff" />
              <circle className="np-pupil" cx="96" cy="89" r="4.5" fill="#1f1f1f" />
            </g>
          </g>
          <path d="M70 114q10-7 20 0" fill="none" stroke="#fff" strokeWidth="4" strokeLinecap="round" />
          <circle cx="52" cy="104" r="5" fill="#fff" opacity="0.25" />
          <circle cx="108" cy="104" r="5" fill="#fff" opacity="0.25" />
        </g>
        {/* magnifier, swept in front of the bag */}
        <g className="np-glass">
          <line x1="132" y1="118" x2="148" y2="136" stroke="#3c4043" strokeWidth="7" strokeLinecap="round" />
          <circle cx="122" cy="106" r="16" fill="rgba(234,241,254,0.85)" stroke="#3c4043" strokeWidth="5" />
          <path d="M114 100a9 9 0 0 1 8-4" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" />
        </g>
      </svg>
    </div>
    <h4 className="np-title">{title}</h4>
    {text && <p className="np-text">{text}</p>}
    {actionLabel && onAction && (
      <button type="button" className="np-btn" onClick={onAction}>
        {actionLabel}
      </button>
    )}
  </div>
);
