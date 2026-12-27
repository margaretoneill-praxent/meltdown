/**
 * Static check: app components never borrow MoneyInput's CSS classes for
 * other fields (review finding S4; Req 4.2, 4.5, 3.13).
 */
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const srcDir = join(process.cwd(), "src");

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? walk(path) : [path];
  });
}

const markup = walk(srcDir).filter(
  (f) => /\.tsx?$/.test(f) && !/\.test\.tsx?$/.test(f),
);

describe("app components reuse no MoneyInput classes (Req 4.2, 4.5, 3.13)", () => {
  it("finds app source files to check", () => {
    expect(markup.length).toBeGreaterThan(0);
  });

  it.each(markup.map((f) => [f.slice(srcDir.length + 1), f]))(
    "%s has no meltdown-money-input class",
    (_name, file) => {
      expect(readFileSync(file, "utf8")).not.toContain("meltdown-money-input");
    },
  );
});
