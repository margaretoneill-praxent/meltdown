/**
 * Mobile-first responsive layout source checks (Req 3.8, 3.9).
 * Real-browser verification lives in app/e2e/responsive.spec.ts.
 */
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { breakpointsPx } from "../../tokens/src/index";

const srcDir = join(process.cwd(), "src");
const winterCss = readFileSync(join(srcDir, "../../tokens/winter.css"), "utf8");

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? walk(path) : [path];
  });
}
const sources = walk(srcDir).filter(
  (f) => !/\.test\.tsx?$/.test(f) && /\.(css|tsx?)$/.test(f),
);

describe("mobile-first responsive layout (Req 3.8, 3.9)", () => {
  it("has a single-column base layout outside any media query (Req 3.8)", () => {
    const base = winterCss.replace(
      /@media[^{]*\{(?:[^{}]*\{[^}]*\})*[^}]*\}/g,
      "",
    );
    expect(base).toMatch(
      /\.meltdown-layout\s*\{[^}]*grid-template-columns\s*:\s*1fr/s,
    );
    expect(base).not.toMatch(/\.meltdown-layout--panel-tools/);
  });

  it("puts the side-by-side panel/tools layout under a min-width query equal to the md token (Req 3.9)", () => {
    expect(winterCss).toMatch(
      new RegExp(
        `@media\\s*\\(\\s*min-width\\s*:\\s*${breakpointsPx.md}px\\s*\\)\\s*\\{[^@]*?\\.meltdown-layout--panel-tools\\s*\\{[^}]*grid-template-columns`,
        "s",
      ),
    );
  });

  it("uses the layout classes in the app shell (Req 3.8)", () => {
    const app = readFileSync(join(srcDir, "App.tsx"), "utf8");
    expect(app).toMatch(/meltdown-layout meltdown-layout--panel-tools/);
  });

  it("uses no max-width (desktop-first) media queries in CSS (Req 3.9)", () => {
    const css = [
      winterCss,
      ...sources
        .filter((f) => f.endsWith(".css"))
        .map((f) => readFileSync(f, "utf8")),
    ];
    for (const text of css) {
      expect(text).not.toMatch(/@(media|container)[^{]*max-width/);
    }
  });

  it("uses no JavaScript breakpoint detection in app source (Req 3.9)", () => {
    for (const file of sources.filter((f) => /\.tsx?$/.test(f))) {
      const text = readFileSync(file, "utf8");
      expect(text, file).not.toMatch(/matchMedia/);
      expect(text, file).not.toMatch(/addEventListener\(\s*["']resize/);
      expect(text, file).not.toMatch(/innerWidth/);
    }
  });
});
