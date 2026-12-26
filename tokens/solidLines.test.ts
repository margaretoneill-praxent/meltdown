/**
 * Static solid-lines test (Req 3.12): every border, outline, and gridline in
 * CSS, TS, and TSX under tokens/, ui/src, and app/src must be solid, never
 * dashed or dotted, and no chart may set strokeDasharray.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const repoRoot = fileURLToPath(new URL("..", import.meta.url));
const roots = ["tokens", "ui/src", "app/src"].map((dir) => join(repoRoot, dir));
const skippedDirs = new Set([
  "node_modules",
  "dist",
  "storybook-static",
  "__snapshots__",
]);

function sourceFiles(dir: string): string[] {
  const files: string[] = [];
  for (const entry of readdirSync(dir)) {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) {
      if (!skippedDirs.has(entry)) files.push(...sourceFiles(path));
    } else if (
      /\.(css|ts|tsx)$/.test(entry) &&
      !/\.(test|spec)\.(ts|tsx)$/.test(entry) &&
      !/\.snap$/.test(entry)
    ) {
      files.push(path);
    }
  }
  return files;
}

const files = roots.flatMap(sourceFiles);

describe("solid lines only (Req 3.12)", () => {
  it("scans CSS, TS, and TSX sources in tokens, ui, and app", () => {
    const names = files.map((file) => relative(repoRoot, file));
    expect(names.some((name) => name.endsWith("winter.css"))).toBe(true);
    expect(names.some((name) => name.startsWith("ui/src"))).toBe(true);
    expect(names.some((name) => name.startsWith("app/src"))).toBe(true);
  });

  it("uses no dashed or dotted line style in any stylesheet (Req 3.12)", () => {
    const offenders = files
      .filter((file) => file.endsWith(".css"))
      .filter((file) => /\b(dashed|dotted)\b/.test(readFileSync(file, "utf8")))
      .map((file) => relative(repoRoot, file));
    expect(offenders).toEqual([]);
  });

  it("sets no strokeDasharray in any TSX chart or component (Req 3.12)", () => {
    const offenders = files
      .filter((file) => file.endsWith(".tsx"))
      .filter((file) => /strokeDasharray/.test(readFileSync(file, "utf8")))
      .map((file) => relative(repoRoot, file));
    expect(offenders).toEqual([]);
  });

  it("uses no dashed or dotted style in CSS-in-TS sources (Req 3.12)", () => {
    const offenders = files
      .filter((file) => /\.(ts|tsx)$/.test(file))
      .filter((file) => /\b(dashed|dotted)\b/.test(readFileSync(file, "utf8")))
      .map((file) => relative(repoRoot, file));
    expect(offenders).toEqual([]);
  });
});
