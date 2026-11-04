import { renderBrandImage } from "@/lib/brand-image";

export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const alt = "Emergent Instruments";

export default function Image() {
  return renderBrandImage(size, 630);
}
