/**
 * Regenerates the PNG brand assets in app/public/ from app/public/favicon.svg
 * (Requirements 12.2, 12.3). Renders the SVG in headless Chromium through
 * Playwright (already an approved dependency) and screenshots it at the exact
 * pixel size. Run from the repo root: node scripts/generate-favicons.mjs
 *
 * The 32px favicon is transparent. The home-screen icons (180, 192, 512) get
 * an opaque Glacier White background, read from tokens/winter.css so this
 * script carries no color literals, because iOS fills transparency with black.
 */
import { readFileSync, statSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const publicDir = resolve(root, "app/public");
const require = createRequire(resolve(root, "app/package.json"));
const { chromium } = require("playwright");

const svg = readFileSync(resolve(publicDir, "favicon.svg"), "utf8");
const css = readFileSync(resolve(root, "tokens/winter.css"), "utf8");
const glacier = css.match(/--meltdown-glacier-white:\s*([^;]+);/)?.[1].trim();
if (!glacier)
  throw new Error("--meltdown-glacier-white not found in winter.css");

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
    const background = opaque ? glacier : "transparent";
    await page.setContent(
      `<!doctype html><style>html,body{margin:0;background:${background}}
       svg{display:block;position:absolute;inset:${inset}px;
       width:${size - inset * 2}px;height:${size - inset * 2}px}</style>${svg}`,
    );
    const out = resolve(publicDir, file);
    await page.screenshot({ path: out, omitBackground: !opaque });
    await page.close();
    console.log(`${file} ${size}x${size} (${statSync(out).size} bytes)`);
  }
} finally {
  await browser.close();
}
