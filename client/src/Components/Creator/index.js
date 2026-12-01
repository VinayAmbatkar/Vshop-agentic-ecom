import { FaGithub } from "react-icons/fa";
import { PiArrowUpRightBold, PiStarFill } from "react-icons/pi";
import "./style.css";

export const CREATOR_NAME = "Vinay Ambatkar";
export const CREATOR_GITHUB = "https://github.com/VinayAmbatkar/Vshop-agentic-ecom";

// The creator's name: letters wave in one by one, then a colour shimmer
// sweeps across them, with a small star orbiting the name.
export const CreatorName = ({ className = "" }) => (
  <span className={`cr-name ${className}`} aria-label={CREATOR_NAME}>
    <span className="cr-star" aria-hidden="true">
      <PiStarFill />
    </span>
    <span className="cr-letters" aria-hidden="true">
      {CREATOR_NAME.split("").map((ch, i) => (
        <span key={i} className="cr-ch" style={{ "--i": i }}>
          {ch === " " ? " " : ch}
        </span>
      ))}
    </span>
  </span>
);

// GitHub repo button with a rotating gradient border.
export const GithubButton = ({ compact = false, className = "" }) => (
  <a
    href={CREATOR_GITHUB}
    target="_blank"
    rel="noopener noreferrer"
    className={`cr-gh ${compact ? "compact" : ""} ${className}`}
  >
    <span className="cr-gh-inner">
      <FaGithub className="cr-gh-cat" />
      <span className="cr-gh-text">
        <b>{compact ? "View on GitHub" : "VinayAmbatkar / Vshop-agentic-ecom"}</b>
        {!compact && <small>Star the repo on GitHub</small>}
      </span>
      <PiArrowUpRightBold className="cr-gh-arrow" />
    </span>
  </a>
);

// Renders `text`, swapping every mention of the creator for the animated name.
export const withCreatorName = (text) => {
  const parts = String(text).split(CREATOR_NAME);
  if (parts.length === 1) return text;
  return parts.flatMap((p, i) => (i === 0 ? [p] : [<CreatorName key={i} />, p]));
};
