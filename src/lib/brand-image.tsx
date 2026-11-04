import { ImageResponse } from "next/og";
import { ART_H, ART_W, eiMarkSvg } from "./ei-mark.mjs";

// Terminal palettes. The site uses phosphor; amber is kept for later use.
export const PALETTES = {
  phosphor: { ink: "#33ff66", screen: "#050a05" },
  amber: { ink: "#ffb000", screen: "#0a0700" },
};

type Palette = keyof typeof PALETTES;

// Space around the artwork for the glow, in artwork units.
const GLOW_PAD = 40;

// Renders the "Ei" wordmark centered on the terminal background. `markWidth` is the
// width of the letters in pixels; marks too small to show a glow are drawn flat.
export function renderBrandImage(
  size: { width: number; height: number },
  markWidth: number,
  palette: Palette = "phosphor"
) {
  const { ink, screen } = PALETTES[palette];
  const glow = markWidth >= 100;
  const pad = glow ? GLOW_PAD : 0;
  const scale = markWidth / ART_W;
  const width = (ART_W + pad * 2) * scale;
  const height = (ART_H + pad * 2) * scale;
  const src = `data:image/svg+xml;base64,${Buffer.from(eiMarkSvg({ ink, glow, pad })).toString("base64")}`;
  return new ImageResponse(
    (
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          width: "100%",
          height: "100%",
          backgroundColor: screen,
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text */}
        <img src={src} width={width} height={height} />
      </div>
    ),
    size
  );
}
