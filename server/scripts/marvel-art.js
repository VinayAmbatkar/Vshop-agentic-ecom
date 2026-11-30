// Generates simple flat product illustrations (SVG) for the Marvel fan
// merch in the demo catalogue. Hero colours and generic motifs only: no
// official logos or artwork.

const W = 800;
const ink = "#1f1f1f";

// ---------- motifs drawn on the product ----------
const motifs = {
  web: (x, y, s, c) => {
    const r = 70 * s;
    let d = "";
    for (let i = 0; i < 8; i++) {
      const a = (Math.PI * 2 * i) / 8;
      d += `M${x} ${y}L${x + r * Math.cos(a)} ${y + r * Math.sin(a)}`;
    }
    const rings = [0.35, 0.65, 0.95]
      .map((k) => {
        const pts = Array.from({ length: 9 }, (_, i) => {
          const a = (Math.PI * 2 * i) / 8;
          return `${x + r * k * Math.cos(a)} ${y + r * k * Math.sin(a)}`;
        });
        return `M${pts.join("L")}`;
      })
      .join("");
    return `<path d="${d}${rings}" fill="none" stroke="${c}" stroke-width="${5 * s}" stroke-linecap="round" stroke-linejoin="round"/>`;
  },
  reactor: (x, y, s, c) =>
    `<circle cx="${x}" cy="${y}" r="${62 * s}" fill="${c}" opacity="0.25"/>` +
    `<circle cx="${x}" cy="${y}" r="${46 * s}" fill="#e8fbff" stroke="${c}" stroke-width="${8 * s}"/>` +
    `<circle cx="${x}" cy="${y}" r="${18 * s}" fill="${c}"/>`,
  star: (x, y, s, c) => {
    const pts = Array.from({ length: 10 }, (_, i) => {
      const r = (i % 2 ? 26 : 64) * s;
      const a = -Math.PI / 2 + (Math.PI * i) / 5;
      return `${x + r * Math.cos(a)},${y + r * Math.sin(a)}`;
    }).join(" ");
    return `<polygon points="${pts}" fill="${c}"/>`;
  },
  claws: (x, y, s, c) =>
    [-34, 0, 34]
      .map((dx) => `<path d="M${x + dx * s - 14 * s} ${y - 60 * s}Q${x + dx * s + 10 * s} ${y} ${x + dx * s - 4 * s} ${y + 62 * s}" fill="none" stroke="${c}" stroke-width="${12 * s}" stroke-linecap="round"/>`)
      .join(""),
  bolt: (x, y, s, c) =>
    `<polygon points="${[[10, -70], [-34, 8], [-2, 8], [-14, 70], [34, -12], [2, -12]].map(([a, b]) => `${x + a * s},${y + b * s}`).join(" ")}" fill="${c}"/>`,
  horns: (x, y, s, c) =>
    `<path d="M${x - 30 * s} ${y + 40 * s}Q${x - 40 * s} ${y - 30 * s} ${x - 90 * s} ${y - 60 * s}Q${x - 50 * s} ${y + 10 * s} ${x - 10 * s} ${y + 40 * s}Z" fill="${c}"/>` +
    `<path d="M${x + 30 * s} ${y + 40 * s}Q${x + 40 * s} ${y - 30 * s} ${x + 90 * s} ${y - 60 * s}Q${x + 50 * s} ${y + 10 * s} ${x + 10 * s} ${y + 40 * s}Z" fill="${c}"/>`,
  eye: (x, y, s, c) =>
    `<path d="M${x - 70 * s} ${y}Q${x} ${y - 60 * s} ${x + 70 * s} ${y}Q${x} ${y + 60 * s} ${x - 70 * s} ${y}Z" fill="#fff6d6" stroke="${c}" stroke-width="${7 * s}"/>` +
    `<circle cx="${x}" cy="${y}" r="${22 * s}" fill="${c}"/>`,
  // A wide white grin with jagged teeth.
  teeth: (x, y, s, c) => {
    const w = 170 * s;
    const n = 9;
    const top = Array.from({ length: n + 1 }, (_, i) => {
      const px = x - w / 2 + (w * i) / n;
      const lift = Math.sin((Math.PI * i) / n) * 34 * s;
      return `${px},${y - 10 * s + lift * 0.2} ${px + w / n / 2},${y + 16 * s + lift * 0.6}`;
    }).join(" ");
    return (
      `<path d="M${x - w / 2 - 14 * s} ${y - 34 * s}Q${x} ${y + 10 * s} ${x + w / 2 + 14 * s} ${y - 34 * s}Q${x} ${y + 110 * s} ${x - w / 2 - 14 * s} ${y - 34 * s}Z" fill="${c}" stroke="${ink}" stroke-width="${5 * s}"/>` +
      `<polyline points="${top}" fill="none" stroke="${ink}" stroke-width="${4 * s}" stroke-linejoin="round"/>`
    );
  },
  word: (text) => (x, y, s, c) =>
    `<text x="${x}" y="${y + 18 * s}" text-anchor="middle" font-family="Arial Black, Arial, sans-serif" font-weight="900" font-size="${52 * s}" fill="${c}" stroke="${ink}" stroke-width="${3 * s}" paint-order="stroke" transform="rotate(-6 ${x} ${y})">${text}</text>`,
};

// ---------- product shapes ----------
const shapes = {
  tee: ({ c1, c2, motif, mc }) =>
    `<path d="M250 230L330 190Q400 236 470 190L550 230L640 330L575 385L540 350L540 640Q400 660 260 640L260 350L225 385L160 330Z" fill="${c1}" stroke="${ink}" stroke-width="6" stroke-linejoin="round"/>` +
    `<path d="M330 190Q400 250 470 190" fill="none" stroke="${c2}" stroke-width="14"/>` +
    motif(400, 440, 1.2, mc),
  hoodie: ({ c1, c2, motif, mc }) =>
    `<ellipse cx="400" cy="225" rx="105" ry="62" fill="${c2}" stroke="${ink}" stroke-width="6"/>` +
    `<path d="M250 240L330 205Q400 250 470 205L550 240L620 330L645 600L585 612L560 390L545 390L545 655Q400 672 255 655L255 390L240 390L215 612L155 600L180 330Z" fill="${c1}" stroke="${ink}" stroke-width="6" stroke-linejoin="round"/>` +
    `<path d="M320 560H480V630Q400 640 320 630Z" fill="${c2}" opacity="0.6"/>` +
    `<path d="M385 255V330M415 255V330" stroke="#fff" stroke-width="5" stroke-linecap="round"/>` +
    motif(400, 440, 0.95, mc),
  mug: ({ c1, c2, motif, mc }) =>
    `<path d="M520 340Q640 340 640 450Q640 560 520 560" fill="none" stroke="${ink}" stroke-width="46"/>` +
    `<path d="M520 340Q640 340 640 450Q640 560 520 560" fill="none" stroke="${c2}" stroke-width="30"/>` +
    `<rect x="230" y="260" width="300" height="370" rx="28" fill="${c1}" stroke="${ink}" stroke-width="6"/>` +
    `<ellipse cx="380" cy="262" rx="150" ry="22" fill="#3b2a20" stroke="${ink}" stroke-width="6"/>` +
    motif(380, 450, 1.1, mc),
  cap: ({ c1, c2, motif, mc }) =>
    `<path d="M520 500Q700 490 712 548Q610 572 500 540Z" fill="${c2}" stroke="${ink}" stroke-width="6" stroke-linejoin="round"/>` +
    `<path d="M190 530Q190 260 400 260Q590 260 590 530Z" fill="${c1}" stroke="${ink}" stroke-width="6" stroke-linejoin="round"/>` +
    `<circle cx="398" cy="262" r="14" fill="${c2}" stroke="${ink}" stroke-width="5"/>` +
    `<path d="M400 270Q330 400 300 530M400 270Q470 400 500 530" fill="none" stroke="${ink}" stroke-width="3" opacity="0.35"/>` +
    motif(395, 440, 1.7, mc),
  backpack: ({ c1, c2, motif, mc }) =>
    `<path d="M350 230Q350 170 400 170Q450 170 450 230" fill="none" stroke="${ink}" stroke-width="16"/>` +
    `<rect x="250" y="220" width="300" height="420" rx="80" fill="${c1}" stroke="${ink}" stroke-width="6"/>` +
    `<rect x="300" y="470" width="200" height="130" rx="30" fill="${c2}" stroke="${ink}" stroke-width="6"/>` +
    `<path d="M320 500H480" stroke="${ink}" stroke-width="5" stroke-dasharray="10 8"/>` +
    motif(400, 345, 0.95, mc),
  hammer: ({ c1, c2 }) =>
    `<rect x="372" y="360" width="56" height="300" rx="14" fill="#7a4b2a" stroke="${ink}" stroke-width="6"/>` +
    [400, 440, 480, 520, 560, 600].map((y) => `<path d="M372 ${y}L428 ${y + 24}" stroke="#4e2f19" stroke-width="7"/>`).join("") +
    `<path d="M400 660Q350 720 400 740Q450 720 400 660" fill="none" stroke="#4e2f19" stroke-width="10"/>` +
    `<rect x="230" y="200" width="340" height="180" rx="24" fill="${c1}" stroke="${ink}" stroke-width="6"/>` +
    `<rect x="230" y="200" width="340" height="40" rx="18" fill="#fff" opacity="0.35"/>` +
    `<path d="M300 290H500" stroke="${c2}" stroke-width="10" stroke-linecap="round"/>`,
  planter: ({ c1, c2 }) =>
    `<path d="M400 420Q330 330 300 250Q370 290 400 380Q420 270 470 220Q450 330 410 420Z" fill="${c2}" stroke="${ink}" stroke-width="5" stroke-linejoin="round"/>` +
    `<path d="M405 420Q480 360 540 330Q500 400 420 430Z" fill="${c2}" stroke="${ink}" stroke-width="5"/>` +
    `<path d="M280 420H520L490 650Q400 665 310 650Z" fill="${c1}" stroke="${ink}" stroke-width="6" stroke-linejoin="round"/>` +
    `<path d="M300 470Q350 480 330 540M480 480Q450 520 470 600" fill="none" stroke="${ink}" stroke-width="4" opacity="0.35"/>` +
    `<circle cx="365" cy="520" r="13" fill="${ink}"/><circle cx="435" cy="520" r="13" fill="${ink}"/>` +
    `<path d="M370 570Q400 595 430 570" fill="none" stroke="${ink}" stroke-width="7" stroke-linecap="round"/>`,
  pendant: ({ c1, motif, mc }) =>
    `<path d="M250 140L400 360L550 140" fill="none" stroke="${c1}" stroke-width="8" stroke-dasharray="2 14" stroke-linecap="round"/>` +
    `<circle cx="400" cy="470" r="130" fill="${c1}" stroke="${ink}" stroke-width="6"/>` +
    `<circle cx="400" cy="470" r="100" fill="#3a2a12" stroke="${ink}" stroke-width="4"/>` +
    `<rect x="385" y="320" width="30" height="40" rx="8" fill="${c1}" stroke="${ink}" stroke-width="5"/>` +
    motif(400, 470, 0.95, mc),
  phonecase: ({ c1, c2, motif, mc }) =>
    `<rect x="290" y="150" width="220" height="480" rx="44" fill="${c1}" stroke="${ink}" stroke-width="6"/>` +
    `<rect x="315" y="180" width="80" height="90" rx="20" fill="${c2}" stroke="${ink}" stroke-width="5"/>` +
    `<circle cx="337" cy="205" r="12" fill="${ink}"/><circle cx="372" cy="245" r="12" fill="${ink}"/>` +
    motif(400, 440, 1.1, mc),
  mousepad: ({ c1, c2, motif, mc }) =>
    `<rect x="130" y="270" width="540" height="300" rx="34" fill="${c1}" stroke="${ink}" stroke-width="6"/>` +
    `<rect x="130" y="270" width="540" height="300" rx="34" fill="none" stroke="${c2}" stroke-width="10" stroke-dasharray="24 14" transform="translate(0 0)"/>` +
    motif(400, 420, 1.3, mc),
  poster: ({ c1, c2, motif, mc }) =>
    `<rect x="210" y="130" width="380" height="540" rx="10" fill="#fff" stroke="${ink}" stroke-width="6"/>` +
    `<rect x="230" y="150" width="340" height="250" fill="${c1}" stroke="${ink}" stroke-width="5"/>` +
    `<rect x="230" y="410" width="165" height="240" fill="${c2}" stroke="${ink}" stroke-width="5"/>` +
    `<rect x="405" y="410" width="165" height="240" fill="#ffd23f" stroke="${ink}" stroke-width="5"/>` +
    Array.from({ length: 30 }, (_, i) => `<circle cx="${245 + (i % 6) * 26}" cy="${430 + Math.floor(i / 6) * 26}" r="6" fill="#fff" opacity="0.35"/>`).join("") +
    motif(400, 275, 1.2, mc) +
    motifs.word("POW!")(487, 520, 0.8, "#e23636"),
  lamp: ({ c1 }) => {
    const gems = ["#8a2be2", "#1e90ff", "#e23636", "#ffd23f", "#ff8c1a", "#2ecc71"];
    return (
      `<rect x="300" y="580" width="200" height="60" rx="16" fill="${c1}" stroke="${ink}" stroke-width="6"/>` +
      `<path d="M260 580Q260 300 400 260Q540 300 540 580Z" fill="#fff4d0" stroke="${ink}" stroke-width="6"/>` +
      `<path d="M260 580Q260 300 400 260Q540 300 540 580Z" fill="#ffd23f" opacity="0.25"/>` +
      gems.map((g, i) => {
        const a = Math.PI + (Math.PI * (i + 0.5)) / gems.length;
        const x = 400 + 105 * Math.cos(a);
        const y = 500 + 150 * Math.sin(a);
        return `<circle cx="${x}" cy="${y}" r="24" fill="${g}" stroke="${ink}" stroke-width="5"/><circle cx="${x - 7}" cy="${y - 8}" r="6" fill="#fff" opacity="0.7"/>`;
      }).join("")
    );
  },
  socks: ({ c1, c2 }) => {
    const sock = (dx, rot) =>
      `<g transform="translate(${dx} 0) rotate(${rot} 400 400)">` +
      `<path d="M330 170H450V470Q450 520 500 540L560 565Q600 585 585 625Q570 660 520 650L380 610Q330 595 330 540Z" fill="${c1}" stroke="${ink}" stroke-width="6" stroke-linejoin="round"/>` +
      `<rect x="330" y="170" width="120" height="50" fill="${c2}" stroke="${ink}" stroke-width="5"/>` +
      `<path d="M330 290H450M330 340H450" stroke="${c2}" stroke-width="16"/>` +
      `</g>`;
    return sock(-80, -6) + sock(60, 6);
  },
};

/** Returns a complete SVG document for one product. */
function productSvg({ shape, bg, c1, c2, motif, motifArg, mc }) {
  const m = motif === "word" ? motifs.word(motifArg) : motifs[motif] || (() => "");
  const body = shapes[shape]({ c1, c2, motif: m, mc: mc || c2 });
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${W}" viewBox="0 0 ${W} ${W}">` +
    `<rect width="${W}" height="${W}" fill="${bg}"/>` +
    `<ellipse cx="400" cy="700" rx="230" ry="26" fill="#000" opacity="0.08"/>` +
    body +
    `</svg>`
  );
}

module.exports = { productSvg };
