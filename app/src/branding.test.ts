// @vitest-environment node
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const appRoot = resolve(__dirname, "..");
const html = readFileSync(resolve(appRoot, "index.html"), "utf8");
const manifest = JSON.parse(
  readFileSync(resolve(appRoot, "public/site.webmanifest"), "utf8"),
) as {
  name: string;
  short_name: string;
  display: string;
  icons: { src: string; sizes: string }[];
};

describe("branding", () => {
  it("page title is Meltdown (Req 12.1)", () => {
    expect(html).toMatch(/<title>Meltdown<\/title>/);
  });

  it("links yeti favicons for tabs and home screen (Req 12.2)", () => {
    expect(html).not.toMatch(/image\/svg\+xml/);
    expect(html).not.toMatch(/favicon\.svg/);
    expect(html).toMatch(/rel="icon"[^>]*href="\/favicon-32\.png"/);
    expect(html).toMatch(
      /rel="apple-touch-icon"[^>]*href="\/favicon-180\.png"/,
    );
    for (const file of ["favicon-32.png", "favicon-180.png"]) {
      expect(() =>
        readFileSync(resolve(appRoot, "public", file)),
      ).not.toThrow();
    }
  });

  it("links the web app manifest (Req 12.3)", () => {
    expect(html).toMatch(/rel="manifest"[^>]*href="\/site\.webmanifest"/);
  });

  it("manifest carries the Meltdown name and 192/512 icons that exist (Req 12.3)", () => {
    expect(manifest.name).toBe("Meltdown");
    expect(manifest.short_name).toBe("Meltdown");
    expect(manifest.display).toBe("standalone");
    expect(manifest.icons.map((i) => i.sizes)).toEqual(["192x192", "512x512"]);
    for (const icon of manifest.icons) {
      expect(() =>
        readFileSync(resolve(appRoot, "public", icon.src.slice(1))),
      ).not.toThrow();
    }
  });
});
