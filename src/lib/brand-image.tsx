import { ImageResponse } from "next/og";

// Terminal palettes. The site uses phosphor; amber is kept for later use.
export const PALETTES = {
  phosphor: { ink: "#33ff66", screen: "#050a05" },
  amber: { ink: "#ffb000", screen: "#0a0700" },
};

type Palette = keyof typeof PALETTES;

// The three squares of public/Ei-v2.png, measured on its 1254 px canvas: [left, top, width, height].
const SOURCE = 1254;
const SQUARES = [
  [627, 241, 405, 402],
  [388, 652, 221, 220],
  [236, 886, 137, 138],
];

// Renders the Ei mark on the terminal background, framed as in the source image.
export function renderBrandImage(
  size: { width: number; height: number },
  markSize: number,
  palette: Palette = "phosphor"
) {
  const { ink, screen } = PALETTES[palette];
  const scale = markSize / SOURCE;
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
        <div style={{ display: "flex", position: "relative", width: markSize, height: markSize }}>
          {SQUARES.map(([left, top, width, height]) => (
            <div
              key={left}
              style={{
                position: "absolute",
                left: left * scale,
                top: top * scale,
                width: width * scale,
                height: height * scale,
                backgroundColor: ink,
              }}
            />
          ))}
        </div>
      </div>
    ),
    size
  );
}
