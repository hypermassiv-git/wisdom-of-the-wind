import { shareImage } from "@/lib/brand";

export const alt = "Wisdom of the Wind: Top strategies on Neverland";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function Image() {
  return shareImage({ motif: "wind", name: "Wisdom of the Wind", tagline: "Top strategies on Neverland", domain: "wisdom-of-the-wind.vercel.app" });
}
