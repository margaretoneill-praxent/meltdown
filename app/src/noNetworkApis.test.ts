// @vitest-environment node
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";

const root = resolve(__dirname, "../..");
const FORBIDDEN = [
  "fetch(",
  "XMLHttpRequest",
  "sendBeacon",
  "WebSocket",
  "EventSource",
];

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sourceFiles(path);
    const isSource = /\.(ts|tsx)$/.test(name);
    const isTest =
      /\.test\.(ts|tsx)$/.test(name) || /\.stories\.tsx$/.test(name);
    return isSource && !isTest ? [path] : [];
  });
}

describe("source contains no network APIs (Req 1.1, 1.4)", () => {
  it.each(["app/src", "ui/src", "engine/src"])(
    "%s has no fetch, XHR, beacon, WebSocket, or EventSource (Req 1.4)",
    (dir) => {
      const files = sourceFiles(join(root, dir));
      expect(files.length).toBeGreaterThan(0);
      for (const file of files) {
        const text = readFileSync(file, "utf8");
        for (const word of FORBIDDEN) {
          expect(text.includes(word), `${file} uses ${word}`).toBe(false);
        }
      }
    },
  );
});
