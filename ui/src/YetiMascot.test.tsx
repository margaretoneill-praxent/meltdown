import { render, screen } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { YetiMascot } from "./YetiMascot";

const css = readFileSync("src/YetiMascot.css", "utf8");

describe("YetiMascot renders an accessible happy yeti (Req 3.5, 4.2)", () => {
  it("exposes role img with the default accessible name", () => {
    render(<YetiMascot />);
    expect(
      screen.getByRole("img", { name: "Meltdown the happy yeti" }),
    ).toBeInTheDocument();
  });

  it("accepts a custom title and size", () => {
    render(<YetiMascot title="Winter yeti" size="lg" />);
    const img = screen.getByRole("img", { name: "Winter yeti" });
    expect(img).toHaveClass("meltdown-yeti", "meltdown-yeti--lg");
  });

  it("defaults to the md size", () => {
    render(<YetiMascot />);
    expect(screen.getByRole("img")).toHaveClass("meltdown-yeti--md");
  });
});

describe("YetiMascot uses palette variables only (Req 3.5, 3.4)", () => {
  it("sets no color attributes inline in the SVG markup", () => {
    const { container } = render(<YetiMascot />);
    const svg = container.querySelector("svg") as SVGElement;
    const markup = svg.outerHTML;
    expect(markup).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    expect(markup).not.toMatch(/rgba?\(/);
    for (const el of svg.querySelectorAll("[fill], [stroke], [style]")) {
      for (const attr of ["fill", "stroke", "style"]) {
        const value = el.getAttribute(attr);
        if (value !== null) expect(value).toMatch(/var\(|none|currentColor/);
      }
    }
  });

  it("references only var(--meltdown-*) colors in its stylesheet", () => {
    expect(css).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    expect(css).not.toMatch(/rgba?\(/);
    const colorDecls = css.match(/(?:fill|stroke):\s*[^;]+;/g) ?? [];
    expect(colorDecls.length).toBeGreaterThan(0);
    for (const decl of colorDecls) {
      expect(decl).toMatch(/var\(--meltdown-|none/);
    }
  });
});

describe("YetiMascot idle animation respects reduced motion (Req 3.5)", () => {
  it("defines an idle animation", () => {
    expect(css).toMatch(/@keyframes/);
    expect(css).toMatch(/animation:/);
  });

  it("disables animation under prefers-reduced-motion: reduce", () => {
    const block =
      /@media \(prefers-reduced-motion: reduce\)\s*\{[^@]*animation:\s*none/.exec(
        css,
      );
    expect(block).not.toBeNull();
  });
});

describe("YetiMascot is a hand-authored full-figure yeti (Req 3.5)", () => {
  const groups = [
    "body",
    "fur-strokes",
    "arms",
    "hands",
    "face",
    "blush",
    "eyes",
    "mouth",
    "fangs",
    "tongue",
    "feet",
  ];

  it.each(groups)("contains the %s group (Req 3.5)", (name) => {
    const { container } = render(<YetiMascot />);
    expect(container.querySelector(`.meltdown-yeti__${name}`)).not.toBeNull();
  });

  it("uses a 200 by 210 viewBox and embeds no raster image (Req 3.5)", () => {
    const { container } = render(<YetiMascot />);
    const svg = container.querySelector("svg") as SVGElement;
    expect(svg.getAttribute("viewBox")).toBe("0 0 200 210");
    expect(svg.querySelector("image")).toBeNull();
    expect(svg.outerHTML).not.toMatch(/base64|data:/);
  });

  it("draws two raised arms, two closed-arc eyes and two fangs (Req 3.5)", () => {
    const { container } = render(<YetiMascot />);
    expect(container.querySelectorAll(".meltdown-yeti__arm")).toHaveLength(2);
    expect(container.querySelectorAll(".meltdown-yeti__eye")).toHaveLength(2);
    expect(container.querySelectorAll(".meltdown-yeti__fang")).toHaveLength(2);
  });

  it("colors the tongue and blush with the mascot accent token (Req 3.5, 3.4)", () => {
    expect(css).toMatch(
      /\.meltdown-yeti__tongue\s*\{[^}]*fill:\s*var\(--meltdown-mascot-accent\)/,
    );
    expect(css).toMatch(
      /\.meltdown-yeti__blush[^{]*\{[^}]*stroke:\s*var\(--meltdown-mascot-accent\)/,
    );
  });

  it("outlines every shape with Midnight Slate at one consistent width (Req 3.5)", () => {
    expect(css).toMatch(/--meltdown-yeti-outline-width:\s*[\d.]+/);
    expect(css).toMatch(/stroke:\s*var\(--meltdown-midnight-slate\)/);
    expect(css).toMatch(/stroke-width:\s*var\(--meltdown-yeti-outline-width\)/);
  });

  it("animates a gentle arm wave that stops under reduced motion (Req 3.5)", () => {
    expect(css).toMatch(/@keyframes meltdown-yeti-wave/);
    expect(css).toMatch(
      /@media \(prefers-reduced-motion: reduce\)\s*\{[^@]*__arm[^@]*animation:\s*none/,
    );
  });
});
