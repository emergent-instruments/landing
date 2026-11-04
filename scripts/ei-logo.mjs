// Generates the "Ei" wordmark files in public/brand/ei-logo*.{svg,png}.
// Run with: node scripts/ei-logo.mjs
import { writeFile } from "node:fs/promises";
import { ImageResponse } from "next/og.js";
import { ART_H, ART_W, eiMarkSvg } from "../src/lib/ei-mark.mjs";

const PHOSPHOR = "#33ff66";
const SCREEN = "#050a05";

// A square badge: the mark centered on the terminal background with the site's glow.
function badge() {
  const pad = 200;
  const side = ART_W + pad * 2;
  const inner = eiMarkSvg({ ink: PHOSPHOR, glow: true, pad: 40 }).replace(/^<svg[^>]*>|<\/svg>$/g, "");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${side} ${side}"><rect width="${side}" height="${side}" fill="${SCREEN}"/><g transform="translate(${pad - 40} ${(side - ART_H) / 2 - 40})">${inner}</g></svg>
`;
}

async function png(svg, width, height, file) {
  const src = `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
  const image = new ImageResponse(
    { type: "img", props: { src, width, height, style: { width, height } } },
    { width, height }
  );
  await writeFile(file, Buffer.from(await image.arrayBuffer()));
}

const mark = eiMarkSvg({ ink: PHOSPHOR }) + "\n";
await writeFile("public/brand/ei-logo.svg", mark);
await writeFile("public/brand/ei-logo-badge.svg", badge());
await png(mark, ART_W * 2, ART_H * 2, "public/brand/ei-logo.png");
await png(badge(), 1024, 1024, "public/brand/ei-logo-badge.png");
console.log("wrote public/brand/ei-logo{,-badge}.{svg,png}");
