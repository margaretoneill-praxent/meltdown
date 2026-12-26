import "./YetiMascot.css";
import lg1Png from "./assets/yeti/yeti-lg-1x.png";
import lg1Webp from "./assets/yeti/yeti-lg-1x.webp";
import lg2Png from "./assets/yeti/yeti-lg-2x.png";
import lg2Webp from "./assets/yeti/yeti-lg-2x.webp";
import md1Png from "./assets/yeti/yeti-md-1x.png";
import md1Webp from "./assets/yeti/yeti-md-1x.webp";
import md2Png from "./assets/yeti/yeti-md-2x.png";
import md2Webp from "./assets/yeti/yeti-md-2x.webp";
import sm1Png from "./assets/yeti/yeti-sm-1x.png";
import sm1Webp from "./assets/yeti/yeti-sm-1x.webp";
import sm2Png from "./assets/yeti/yeti-sm-2x.png";
import sm2Webp from "./assets/yeti/yeti-sm-2x.webp";

export interface YetiMascotProps {
  size?: "sm" | "md" | "lg";
  title?: string;
}

/**
 * Width and height match ui/src/assets/yeti/dimensions.json, written by
 * scripts/generate-yeti-assets.mjs from the trimmed artwork aspect ratio.
 */
const SIZES = {
  sm: {
    width: 48,
    height: 50,
    webp: `${sm1Webp} 1x, ${sm2Webp} 2x`,
    png: `${sm1Png} 1x, ${sm2Png} 2x`,
    fallback: sm1Png,
  },
  md: {
    width: 120,
    height: 124,
    webp: `${md1Webp} 1x, ${md2Webp} 2x`,
    png: `${md1Png} 1x, ${md2Png} 2x`,
    fallback: md1Png,
  },
  lg: {
    width: 240,
    height: 248,
    webp: `${lg1Webp} 1x, ${lg2Webp} 2x`,
    png: `${lg1Png} 1x, ${lg2Png} 2x`,
    fallback: lg1Png,
  },
} as const;

/** Meltdown the happy yeti: the product owner's artwork as optimized raster images. */
export function YetiMascot({
  size = "md",
  title = "Meltdown the happy yeti",
}: YetiMascotProps) {
  const asset = SIZES[size];
  const imgProps = {
    className: `meltdown-yeti meltdown-yeti--${size}`,
    src: asset.fallback,
    srcSet: asset.png,
    width: asset.width,
    height: asset.height,
  };
  return (
    <picture>
      <source type="image/webp" srcSet={asset.webp} />
      <img {...imgProps} alt={title} decoding="async" />
    </picture>
  );
}
