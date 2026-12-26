/**
 * Regenerates the PNG brand assets in app/public/ from the product owner's
 * yeti artwork (Requirements 12.2, 12.3). The artwork is cropped to the face
 * and raised hands so it still reads at 32px, then drawn centered on a square
 * canvas in headless Chromium through Playwright (already an approved
 * dependency). Run from the repo root: node scripts/generate-favicons.mjs
 *
 * The 32px favicon is transparent. The home-screen icons (180, 192, 512) get
 * an opaque Glacier White background, read from tokens/winter.css so this
 * script carries no color literals, because iOS fills transparency with black.
 */
import { readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const publicDir = resolve(root, "app/public");
const require = createRequire(resolve(root, "app/package.json"));
const { chromium } = require("playwright");

const art = readFileSync(
  resolve(root, "ui/src/assets/yeti-reference.png"),
).toString("base64");
const css = readFileSync(resolve(root, "tokens/winter.css"), "utf8");
const glacier = css.match(/--meltdown-glacier-white:\s*([^;]+);/)?.[1].trim();
if (!glacier)
  throw new Error("--meltdown-glacier-white not found in winter.css");

// Crop box in source pixels (1227x1282): head and raised hands, no body.
const crop = { x: 3, y: 11, width: 1221, height: 820 };

const targets = [
  { file: "favicon-32.png", size: 32, opaque: false },
  { file: "favicon-180.png", size: 180, opaque: true },
  { file: "icon-192.png", size: 192, opaque: true },
  { file: "icon-512.png", size: 512, opaque: true },
];

const browser = await chromium.launch();
try {
  for (const { file, size, opaque } of targets) {
    const page = await browser.newPage({
      viewport: { width: size, height: size },
    });
    // Opaque icons keep a small margin so the artwork is not cropped by
    // rounded-corner masks; the transparent favicon uses the full canvas.
    const inset = opaque ? Math.round(size * 0.08) : 0;
    const dataUrl = await page.evaluate(
      async ({ art, crop, size, inset, background }) => {
        const img = new Image();
        img.src = `data:image/png;base64,${art}`;
        await img.decode();
        const box = size - inset * 2;
        const scale = box / crop.width;
        const drawHeight = crop.height * scale;
        // Halve repeatedly so the downscale averages instead of aliasing.
        let source = document.createElement("canvas");
        source.width = crop.width;
        source.height = crop.height;
        source
          .getContext("2d")
          .drawImage(
            img,
            crop.x,
            crop.y,
            crop.width,
            crop.height,
            0,
            0,
            crop.width,
            crop.height,
          );
        while (source.width / 2 > box) {
          const next = document.createElement("canvas");
          next.width = Math.round(source.width / 2);
          next.height = Math.round(source.height / 2);
          const nextCtx = next.getContext("2d");
          nextCtx.imageSmoothingQuality = "high";
          nextCtx.drawImage(source, 0, 0, next.width, next.height);
          source = next;
        }
        const canvas = document.createElement("canvas");
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext("2d");
        if (background) {
          ctx.fillStyle = background;
          ctx.fillRect(0, 0, size, size);
        }
        ctx.imageSmoothingQuality = "high";
        ctx.drawImage(
          source,
          inset,
          Math.round((size - drawHeight) / 2),
          box,
          drawHeight,
        );
        return canvas.toDataURL("image/png");
      },
      { art, crop, size, inset, background: opaque ? glacier : null },
    );
    const out = resolve(publicDir, file);
    writeFileSync(out, Buffer.from(dataUrl.split(",")[1], "base64"));
    await page.close();
    console.log(`${file} ${size}x${size} (${statSync(out).size} bytes)`);
  }
} finally {
  await browser.close();
}
