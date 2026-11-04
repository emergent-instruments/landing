import { renderBrandImage } from "@/lib/brand-image";

export const size = { width: 32, height: 32 };
export const contentType = "image/png";

export default function Image() {
  return renderBrandImage(size, 28);
}
