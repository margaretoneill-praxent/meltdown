/**
 * Static checks on the app's own stylesheets and markup (Req 3.3, 3.4, 3.11,
 * 3.12, 3.14). Rendered-browser checks live in the Playwright specs.
 */
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const srcDir = join(process.cwd(), "src");
const winterCss = readFileSync(join(srcDir, "../../tokens/winter.css"), "utf8");

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? walk(path) : [path];
  });
}
const cssFiles = walk(srcDir).filter((f) => f.endsWith(".css"));
const read = (name: string) =>
  readFileSync(join(srcDir, "components", name), "utf8");

describe.each(cssFiles.map((f) => [f.slice(srcDir.length + 1), f]))(
  "app stylesheet %s (Req 3.3, 3.4, 3.12, 3.14)",
  (_name, file) => {
    const source = readFileSync(file, "utf8");
    it("has no dashed or dotted line (Req 3.12)", () => {
      expect(source).not.toMatch(/dashed|dotted/);
    });
    it("has no color, px, or font literals, only tokens (Req 3.3, 3.4)", () => {
      expect(source).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
      expect(source).not.toMatch(/\brgba?\(/);
      expect(source).not.toMatch(/\d+px/);
      for (const m of source.matchAll(/font-family\s*:\s*([^;]+);/g)) {
        expect(m[1]).toMatch(/var\(--meltdown-font-/);
      }
    });
    it("adds no box-shadow focus ring and at most one focus rule per control (Req 3.14)", () => {
      expect(source).not.toMatch(/box-shadow/);
      expect(source).not.toMatch(/:focus-within/);
      const focusRules =
        source.match(/[^{}]*:focus(?:-visible)?[^{]*\{[^}]*\}/g) ?? [];
      expect(focusRules).toHaveLength(0);
    });
  },
);

describe("app typography (Req 3.11)", () => {
  it("the token library gives h1, h2, h3 the Fredoka heading font and body the Inter font", () => {
    expect(winterCss).toMatch(
      /h1,\s*h2,\s*h3,[^{]*\{[^}]*font-family:\s*var\(--meltdown-font-heading\)/s,
    );
    expect(winterCss).toMatch(
      /body\s*\{[^}]*font-family:\s*var\(--meltdown-font-body\)/s,
    );
  });

  it("group legends use the heading font token", () => {
    const css = read("SharedInputsPanel.css");
    expect(css).toMatch(
      /__legend\s*\{[^}]*font-family:\s*var\(--meltdown-font-heading\)/s,
    );
  });

  it("result figures use tabular numerals and the figure size token", () => {
    const css = read("ResultDisplay.css");
    expect(css).toMatch(/font-variant-numeric:\s*tabular-nums/);
    expect(css).toMatch(/font-size:\s*var\(--meltdown-font-size-figure\)/);
    expect(css).toMatch(/font-weight:\s*var\(--meltdown-font-weight-figure\)/);
  });
  it("the fewer-payments count fits through the fluid figure token, not a nowrap workaround (Req 3.16)", () => {
    const css = read("ResultDisplay.css");
    expect(css).not.toMatch(/white-space:\s*nowrap/);
    expect(css).not.toMatch(/@media/);
  });
  it("the years-and-months line uses body text tokens, not the figure size (Req 3.16)", () => {
    const css = read("ResultDisplay.css");
    const rule = css.match(/dd\.meltdown-figure-detail\s*\{([^}]*)\}/)?.[1];
    expect(rule).toBeDefined();
    expect(rule).toMatch(/font-size:\s*var\(--meltdown-font-size-body\)/);
    expect(rule).toMatch(/font-weight:\s*var\(--meltdown-font-weight-body\)/);
    expect(rule).toMatch(/line-height:\s*var\(--meltdown-line-height-body\)/);
  });
});

describe("app fields and buttons reuse the approved components (Req 3.13, 3.14)", () => {
  it("SharedInputsPanel css no longer defines its own field or button frame", () => {
    const css = read("SharedInputsPanel.css");
    expect(css).not.toMatch(/__control|__reset|__label|__field\b/);
  });

  it("SharedInputsPanel and LoanTermField contain no raw <button>", () => {
    expect(read("SharedInputsPanel.tsx")).not.toMatch(/<button/);
    expect(read("LoanTermField.tsx")).not.toMatch(/<button/);
  });

  it("fieldsets drop browser-default margin and min size", () => {
    const css = read("SharedInputsPanel.css");
    expect(css).toMatch(/__group\s*\{[^}]*margin:\s*0/s);
    expect(css).toMatch(/__group\s*\{[^}]*min-inline-size:\s*0/s);
  });
});
