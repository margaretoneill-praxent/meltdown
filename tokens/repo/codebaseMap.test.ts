import { describe, expect, it } from "vitest";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join, resolve } from "node:path";

const ROOT = resolve(__dirname, "..", "..");
const IGNORED = new Set([
  "node_modules",
  "dist",
  "storybook-static",
  "__snapshots__",
  "coverage",
  "test-results",
  "playwright-report",
]);

function read(rel: string): string {
  return readFileSync(join(ROOT, rel), "utf8");
}

/** Paths (relative to the repo root, no trailing slash) named in the tree. */
function treePaths(): string[] {
  const md = read("CODEBASE.md");
  const block = /```[^\n]*\n([\s\S]*?)```/.exec(md);
  if (!block) throw new Error("CODEBASE.md has no fenced tree block");
  const stack: string[] = [];
  const paths: string[] = [];
  for (const line of block[1].split("\n")) {
    const m = /^((?:│ {3}| {4})*)(?:├── |└── )(\S+)/.exec(line);
    if (!m) continue;
    const depth = m[1].length / 4;
    stack.length = depth;
    stack[depth] = m[2].replace(/\/$/, "");
    paths.push(stack.join("/"));
  }
  return paths;
}

function subdirs(rel: string): string[] {
  return readdirSync(join(ROOT, rel))
    .filter((n) => !IGNORED.has(n))
    .filter((n) => statSync(join(ROOT, rel, n)).isDirectory());
}

describe("CODEBASE.md map (Req 13.3)", () => {
  it("exists and README.md links to it (Req 13.3)", () => {
    expect(existsSync(join(ROOT, "CODEBASE.md"))).toBe(true);
    expect(read("README.md")).toMatch(/\]\((\.\/)?CODEBASE\.md\)/);
  });

  it("lists every workspace, scripts, and the .kiro folders (Req 13.3)", () => {
    const pkg = JSON.parse(read("package.json")) as { workspaces: string[] };
    const listed = new Set(treePaths());
    const required = [
      ...pkg.workspaces,
      "scripts",
      ".kiro/specs",
      ".kiro/steering",
      ".kiro/hooks",
    ];
    for (const p of required) expect(listed, p).toContain(p);
  });

  it("lists every first-level source folder and app e2e/public (Req 13.3)", () => {
    const pkg = JSON.parse(read("package.json")) as { workspaces: string[] };
    const listed = new Set(treePaths());
    const required = ["app/e2e", "app/public"];
    for (const ws of pkg.workspaces) {
      if (!existsSync(join(ROOT, ws, "src"))) continue;
      required.push(`${ws}/src`);
      for (const d of subdirs(`${ws}/src`)) required.push(`${ws}/src/${d}`);
    }
    for (const p of required) expect(listed, p).toContain(p);
  });

  it("names only paths that exist (Req 13.3)", () => {
    const paths = treePaths();
    expect(paths.length).toBeGreaterThan(0);
    for (const p of paths) expect(existsSync(join(ROOT, p)), p).toBe(true);
  });
});
