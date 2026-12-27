// @vitest-environment node
/**
 * Build-level check of the code split (Req 3.6, 1.1, 1.4; review finding W3).
 * Runs a real production build into a temp folder with the manifest enabled,
 * then checks that Recharts code is not in the entry chunk and that a
 * separate chunk, loaded by dynamic import, contains it.
 */
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { build } from "vite";

interface ManifestEntry {
  file: string;
  isEntry?: boolean;
  isDynamicEntry?: boolean;
  imports?: string[];
  dynamicImports?: string[];
}

// Vitest runs from the app workspace folder.
const appRoot = process.cwd();
// Class name strings survive minification, so this marks Recharts code.
const RECHARTS_MARKER = "recharts-wrapper";

describe("production build code split (Req 3.6, 1.1, 1.4)", () => {
  let outDir = "";
  let manifest: Record<string, ManifestEntry> = {};
  let readChunk: (file: string) => string;

  beforeAll(async () => {
    outDir = mkdtempSync(join(tmpdir(), "meltdown-build-"));
    await build({
      root: appRoot,
      logLevel: "silent",
      build: { outDir, emptyOutDir: true, manifest: true },
    });
    manifest = JSON.parse(
      readFileSync(join(outDir, ".vite", "manifest.json"), "utf8"),
    );
    readChunk = (file) => readFileSync(join(outDir, file), "utf8");
  }, 120_000);

  afterAll(() => {
    if (outDir) rmSync(outDir, { recursive: true, force: true });
  });

  /** Files the browser loads at startup: the entry and its static imports. */
  function startupFiles(): string[] {
    const entry = Object.values(manifest).find((e) => e.isEntry);
    if (!entry) throw new Error("no entry chunk in the manifest");
    const files = new Set<string>([entry.file]);
    const visit = (keys: string[] = []) => {
      for (const key of keys) {
        const chunk = manifest[key];
        if (chunk && !files.has(chunk.file)) {
          files.add(chunk.file);
          visit(chunk.imports);
        }
      }
    };
    visit(entry.imports);
    return [...files];
  }

  it("keeps Recharts out of every chunk loaded at startup (Req 1.1, 1.4)", () => {
    for (const file of startupFiles()) {
      expect(readChunk(file)).not.toContain(RECHARTS_MARKER);
    }
  });

  it("puts Recharts in a separate chunk the entry loads by dynamic import (Req 3.6, 1.4)", () => {
    const entry = Object.values(manifest).find((e) => e.isEntry);
    const lazyKeys = entry?.dynamicImports ?? [];
    expect(lazyKeys.length).toBeGreaterThan(0);
    const lazyFiles = lazyKeys.map((key) => manifest[key].file);
    expect(lazyFiles.some((f) => readChunk(f).includes(RECHARTS_MARKER))).toBe(
      true,
    );
    for (const file of lazyFiles) {
      expect(startupFiles()).not.toContain(file);
    }
  });
});
