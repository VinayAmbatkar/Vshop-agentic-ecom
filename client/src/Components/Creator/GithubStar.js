import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { FaGithub } from "react-icons/fa";
import { PiArrowUpRightBold, PiStarFill, PiX } from "react-icons/pi";
import { CREATOR_GITHUB, CreatorName } from "./index";

// Header button: opens a "please star it" popup, then the repo in a new tab.
export const GithubStarButton = ({ className = "" }) => {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        className={`ghBtn ${className}`}
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        aria-label="GitHub repository"
      >
        <FaGithub className="ghBtn-cat" />
        <span>GitHub</span>
        <PiStarFill className="ghBtn-star" />
      </button>
      {open && <GithubStarModal onClose={() => setOpen(false)} />}
    </>
  );
};

const GithubStarModal = ({ onClose }) => {
  const goRef = useRef(null);
  const [closing, setClosing] = useState(false);

  const close = () => {
    setClosing(true);
    setTimeout(onClose, 200);
  };

  useEffect(() => {
    goRef.current?.focus();
    const onKey = (e) => e.key === "Escape" && close();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const go = () => {
    window.open(CREATOR_GITHUB, "_blank", "noopener,noreferrer");
    close();
  };

  return createPortal(
    <div className={`gs-overlay ${closing ? "closing" : ""}`} onMouseDown={(e) => e.target === e.currentTarget && close()}>
      <div className="gs-card" role="dialog" aria-modal="true" aria-labelledby="gs-title">
        <button type="button" className="gs-x" onClick={close} aria-label="Close">
          <PiX />
        </button>

        <div className="gs-hero" aria-hidden="true">
          <span className="gs-ring" />
          <span className="gs-logo">
            <FaGithub />
          </span>
          {[0, 1, 2, 3, 4].map((i) => (
            <PiStarFill key={i} className={`gs-spark s${i}`} />
          ))}
        </div>

        <h3 id="gs-title">Enjoying Vshop?</h3>
        <p>
          If you like this project, please give it a <b>star ⭐ on GitHub</b>. It really helps <CreatorName /> keep
          building it.
        </p>

        <div className="gs-stars" aria-hidden="true">
          {[0, 1, 2, 3, 4].map((i) => (
            <PiStarFill key={i} style={{ animationDelay: `${0.25 + i * 0.09}s` }} />
          ))}
        </div>

        <button ref={goRef} type="button" className="gs-go" onClick={go}>
          <FaGithub /> Continue to repo <PiArrowUpRightBold />
        </button>
        <button type="button" className="gs-later" onClick={close}>
          Maybe later
        </button>
      </div>
    </div>,
    document.body
  );
};
