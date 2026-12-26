/**
 * Generates the optimized Yeti mascot images (Requirement 3.5) from the product
 * owner's artwork ui/src/assets/yeti-reference.png, which is left unchanged.
 * The source has a real alpha channel, so no background keying is needed; the
 * script trims the transparent margin (alpha at or below the threshold), then
 * writes sm/md/lg at 1x and 2x as WebP plus PNG fallback into
 * ui/src/assets/yeti/. Uses headless Chromium through Playwright (already an
 * approved dependency) for canvas resampling and encoding.
 * Rerunnable from the repo root: node scripts/generate-yeti-assets.mjs
 */
import { mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const source = resolve(root, "ui/src/assets/yeti-reference.png");
const outDir = resolve(root, "ui/src/assets/yeti");
const require = createRequire(resolve(root, "app/package.json"));
const { chromium } = require("playwright");

// CSS pixel widths for each display size.
const sizes = { sm: 48, md: 120, lg: 240 };
const ALPHA_THRESHOLD = 24;
const WEBP_QUALITY = 0.82;

mkdirSync(outDir, { recursive: true });
const sourceBase64 = readFileSync(source).toString("base64");

const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  const result = await page.evaluate(
    async ({ data, sizes, threshold, quality }) => {
      const img = new Image();
      img.src = `data:image/png;base64,${data}`;
      await img.decode();
      const full = document.createElement("canvas");
      full.width = img.width;
      full.height = img.height;
      const fullCtx = full.getContext("2d");
      fullCtx.drawImage(img, 0, 0);
      const px = fullCtx.getImageData(0, 0, full.width, full.height).data;
      let minX = full.width;
      let minY = full.height;
      let maxX = 0;
      let maxY = 0;
      for (let y = 0; y < full.height; y++) {
        for (let x = 0; x < full.width; x++) {
          if (px[(y * full.width + x) * 4 + 3] > threshold) {
            if (x < minX) minX = x;
            if (x > maxX) maxX = x;
            if (y < minY) minY = y;
            if (y > maxY) maxY = y;
          }
        }
      }
      const cw = maxX - minX + 1;
      const ch = maxY - minY + 1;
      const trimmed = document.createElement("canvas");
      trimmed.width = cw;
      trimmed.height = ch;
      trimmed
        .getContext("2d")
        .drawImage(full, minX, minY, cw, ch, 0, 0, cw, ch);

      // Halve repeatedly so the downscale averages instead of aliasing.
      const resize = (srcCanvas, width, height) => {
        let current = srcCanvas;
        while (current.width / 2 > width) {
          const next = document.createElement("canvas");
          next.width = Math.round(current.width / 2);
          next.height = Math.round(current.height / 2);
          const ctx = next.getContext("2d");
          ctx.imageSmoothingQuality = "high";
          ctx.drawImage(current, 0, 0, next.width, next.height);
          current = next;
        }
        const out = document.createElement("canvas");
        out.width = width;
        out.height = height;
        const ctx = out.getContext("2d");
        ctx.imageSmoothingQuality = "high";
        ctx.drawImage(current, 0, 0, width, height);
        return out;
      };

      const files = [];
      const dims = {};
      for (const [name, cssWidth] of Object.entries(sizes)) {
        const cssHeight = Math.round((cssWidth * ch) / cw);
        dims[name] = { width: cssWidth, height: cssHeight };
        for (const scale of [1, 2]) {
          const canvas = resize(trimmed, cssWidth * scale, cssHeight * scale);
          // The PNG fallback has no lossy mode, so reduce color depth to 5 bits
          // per channel (alpha untouched) to help the deflate stage.
          const pngCanvas = document.createElement("canvas");
          pngCanvas.width = canvas.width;
          pngCanvas.height = canvas.height;
          const pngCtx = pngCanvas.getContext("2d");
          pngCtx.drawImage(canvas, 0, 0);
          const image = pngCtx.getImageData(0, 0, canvas.width, canvas.height);
          for (let i = 0; i < image.data.length; i += 4) {
            if (image.data[i + 3] === 0) continue;
            for (let c = 0; c < 3; c++) {
              image.data[i + c] = Math.min(
                255,
                Math.round(image.data[i + c] / 8) * 8,
              );
            }
          }
          pngCtx.putImageData(image, 0, 0);
          for (const [ext, mime, source] of [
            ["webp", "image/webp", canvas],
            ["png", "image/png", pngCanvas],
          ]) {
            const url = source.toDataURL(mime, quality);
            files.push({
              name: `yeti-${name}-${scale}x.${ext}`,
              base64: url.slice(url.indexOf(",") + 1),
            });
          }
        }
      }
      return { files, dims, trim: { minX, minY, maxX, maxY, cw, ch } };
    },
    {
      data: sourceBase64,
      sizes,
      threshold: ALPHA_THRESHOLD,
      quality: WEBP_QUALITY,
    },
  );

  let total = 0;
  for (const { name, base64 } of result.files) {
    const out = resolve(outDir, name);
    writeFileSync(out, Buffer.from(base64, "base64"));
    const bytes = statSync(out).size;
    total += bytes;
    console.log(`${name} ${bytes} bytes`);
  }
  writeFileSync(
    resolve(outDir, "dimensions.json"),
    `${JSON.stringify(result.dims, null, 2)}\n`,
  );
  console.log("trim", JSON.stringify(result.trim));
  console.log("dimensions", JSON.stringify(result.dims));
  console.log(`total ${total} bytes`);
} finally {
  await browser.close();
}
