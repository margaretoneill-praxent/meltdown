import { render, screen } from "@testing-library/react";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { YetiMascot } from "./YetiMascot";

const css = readFileSync("src/YetiMascot.css", "utf8");
const componentSource = readFileSync("src/YetiMascot.tsx", "utf8");
const assetDir = "src/assets/yeti";
const dimensions = JSON.parse(
  readFileSync(`${assetDir}/dimensions.json`, "utf8"),
) as Record<"sm" | "md" | "lg", { width: number; height: number }>;

describe("YetiMascot renders an accessible happy yeti (Req 3.5, 4.2)", () => {
  it("exposes role img with the default accessible name", () => {
    render(<YetiMascot />);
    expect(
      screen.getByRole("img", { name: "Meltdown the happy yeti" }),
    ).toBeInTheDocument();
  });

  it("uses a custom title as the alt text", () => {
    render(<YetiMascot title="Winter yeti" size="lg" />);
    const img = screen.getByRole("img", { name: "Winter yeti" });
    expect(img).toHaveAttribute("alt", "Winter yeti");
    expect(img).toHaveClass("meltdown-yeti", "meltdown-yeti--lg");
  });

  it("defaults to the md size", () => {
    render(<YetiMascot />);
    expect(screen.getByRole("img")).toHaveClass("meltdown-yeti--md");
  });
});

describe("YetiMascot serves the artwork as optimized raster images (Req 3.5)", () => {
  it("renders a picture with a WebP source and a PNG img fallback", () => {
    const { container } = render(<YetiMascot />);
    const picture = container.querySelector("picture") as HTMLElement;
    expect(picture).not.toBeNull();
    const source = picture.querySelector("source") as HTMLSourceElement;
    expect(source.getAttribute("type")).toBe("image/webp");
    expect(source.getAttribute("srcset")).toMatch(/\.webp/);
    const img = picture.querySelector("img") as HTMLImageElement;
    expect(img.getAttribute("src")).toMatch(/\.png/);
    expect(img).toHaveAttribute("decoding", "async");
  });

  it.each(["sm", "md", "lg"] as const)(
    "%s has fixed width and height from the trimmed aspect ratio (Req 3.5)",
    (size) => {
      render(<YetiMascot size={size} />);
      const img = screen.getByRole("img");
      expect(img).toHaveAttribute("width", String(dimensions[size].width));
      expect(img).toHaveAttribute("height", String(dimensions[size].height));
    },
  );

  it.each(["sm", "md", "lg"] as const)(
    "%s offers 1x and 2x candidates in both srcsets (Req 3.5)",
    (size) => {
      const { container } = render(<YetiMascot size={size} />);
      const source = container.querySelector("source") as HTMLSourceElement;
      const img = container.querySelector("img") as HTMLImageElement;
      for (const srcset of [
        source.getAttribute("srcset") as string,
        img.getAttribute("srcset") as string,
      ]) {
        expect(srcset).toMatch(/ 1x/);
        expect(srcset).toMatch(/ 2x/);
        expect(srcset).toContain(`yeti-${size}`);
      }
    },
  );

  it("has no inline SVG and no color literals in its stylesheet (Req 3.5, 3.4)", () => {
    const { container } = render(<YetiMascot />);
    expect(container.querySelector("svg")).toBeNull();
    expect(css).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    expect(css).not.toMatch(/rgba?\(/);
  });

  it("never imports the original reference artwork (Req 3.5)", () => {
    expect(componentSource).not.toMatch(/yeti-reference/);
  });
});

describe("YetiMascot idle animation respects reduced motion (Req 3.5)", () => {
  it("bobs with a small translateY loop and no arm animation", () => {
    expect(css).toMatch(/@keyframes meltdown-yeti-bob/);
    expect(css).toMatch(/translateY\(/);
    expect(css).toMatch(/animation:\s*meltdown-yeti-bob/);
    expect(css).not.toMatch(/__arm|meltdown-yeti-wave/);
  });

  it("disables animation under prefers-reduced-motion: reduce", () => {
    const block =
      /@media \(prefers-reduced-motion: reduce\)\s*\{[^@]*animation:\s*none/.exec(
        css,
      );
    expect(block).not.toBeNull();
  });
});

describe("generated yeti assets stay within the size budget (Req 3.5)", () => {
  const files = readdirSync(assetDir).filter((f) => /\.(webp|png)$/.test(f));

  it("has sm, md and lg at 1x and 2x in WebP and PNG", () => {
    expect(files).toHaveLength(12);
  });

  it.each(files)("%s is far smaller than the 1.3 MB original", (file) => {
    const bytes = statSync(`${assetDir}/${file}`).size;
    expect(bytes).toBeLessThan(150 * 1024);
    if (file.endsWith(".webp")) expect(bytes).toBeLessThan(60 * 1024);
  });

  it("the largest WebP a browser downloads is under 5% of the original", () => {
    const original = statSync("src/assets/yeti-reference.png").size;
    const webp = statSync(`${assetDir}/yeti-lg-2x.webp`).size;
    expect(webp).toBeLessThan(original * 0.05);
  });
});
