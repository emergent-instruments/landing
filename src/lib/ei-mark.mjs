// The "Ei" wordmark in VT323, as SVG path data.
//
// VT323 draws each bitmap pixel as an 88 x 80 "CRT dot" (in 1000-unit em), tapered at
// the top and bottom corners. The dot outline and the dot positions below were traced
// from the font as rendered at 1000 px; the wordmark is the union of those dots.

// Corner taper of one dot: [inset, y] pairs from the top edge down to full width.
const TAPER = [[4, 0], [3, 1], [2, 6], [1, 13], [0, 23]];
const DOT_W = 88;
const DOT_H = 80;

// Dot origins [x, y] for "E" and "i".
const DOTS = [
  // E
  [0, 0], [80, 0], [160, 0],
  [0, 80], [0, 160],
  [0, 240], [80, 240], [160, 240],
  [0, 320], [0, 400],
  [0, 480], [80, 480], [160, 480],
  // i
  [480, 0],
  [420, 160], [480, 160],
  [480, 240], [480, 320], [480, 400],
  [400, 480], [480, 480], [560, 480],
];

// The traced artwork spans 648 x 560.
export const ART_W = 648;
export const ART_H = 560;

function dotPath([x, y]) {
  const left = TAPER.map(([i, t]) => [x + i, y + t]);
  const right = TAPER.map(([i, t]) => [x + DOT_W - i, y + t]);
  const points = [
    ...right,
    ...[...right].reverse().map(([px, py]) => [px, 2 * y + DOT_H - py]),
    ...left.map(([px, py]) => [px, 2 * y + DOT_H - py]),
    ...[...left].reverse(),
  ];
  return "M" + points.map(([px, py]) => `${px} ${py}`).join("L") + "Z";
}

export const EI_PATH = DOTS.map(dotPath).join("");

// The wordmark as a standalone SVG. `glow` adds the site's phosphor bloom; `pad` is
// space around the artwork in artwork units, so the bloom is not clipped.
export function eiMarkSvg({ ink, glow = false, pad = 0 }) {
  const w = ART_W + pad * 2;
  const h = ART_H + pad * 2;
  const filter = glow
    ? `<defs><filter id="glow" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="14" result="blur"/><feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>`
    : "";
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}">${filter}<path transform="translate(${pad} ${pad})" fill="${ink}"${glow ? ' filter="url(#glow)"' : ""} d="${EI_PATH}"/></svg>`;
}
