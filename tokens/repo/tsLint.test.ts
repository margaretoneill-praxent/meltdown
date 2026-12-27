/**
 * TypeScript lint and type-check gate tests (Req 16.10, 16.11).
 *
 * Fixtures are written to a temp directory inside the repo tree so ESLint
 * applies the root flat config, then removed afterwards. Only Node built-ins
 * are used.
 */
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, describe, expect, it } from "vitest";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
// Inside the engine workspace so the config's TS globs apply to the fixtures.
const fixtureDir = mkdtempSync(join(root, "engine", "tmp-tslint-"));

afterAll(() => {
  rmSync(fixtureDir, { recursive: true, force: true });
});

function lintFixture(name: string, source: string) {
  const file = join(fixtureDir, name);
  writeFileSync(file, source);
  const result = spawnSync(
    "npx",
    ["eslint", "--max-warnings=0", relative(root, file)],
    { cwd: root, encoding: "utf8" },
  );
  return { status: result.status, output: `${result.stdout}${result.stderr}` };
}

describe("TypeScript lint gate (Req 16.10)", () => {
  it("rejects a hook called conditionally in a .tsx file (Req 16.10)", () => {
    const { status, output } = lintFixture(
      "conditional-hook.tsx",
      `import { useState } from "react";
export function Bad({ on }: { on: boolean }) {
  if (on) {
    useState(0);
  }
  return null;
}
`,
    );
    expect(status).not.toBe(0);
    expect(output).toContain("react-hooks/rules-of-hooks");
  });

  it("rejects a useEffect with a missing dependency (Req 16.10)", () => {
    const { status, output } = lintFixture(
      "missing-dep.tsx",
      `import { useEffect } from "react";
export function Bad({ id }: { id: string }) {
  useEffect(() => {
    document.title = id;
  }, []);
  return null;
}
`,
    );
    expect(status).not.toBe(0);
    expect(output).toContain("react-hooks/exhaustive-deps");
  });

  it("rejects an unused variable in a .ts file (Req 16.10)", () => {
    const { status, output } = lintFixture(
      "unused.ts",
      `export function f(): number {
  const unused = 1;
  return 2;
}
`,
    );
    expect(status).not.toBe(0);
    expect(output).toContain("no-unused-vars");
  });

  it("rejects a hex color literal in a .tsx file (Req 16.10)", () => {
    // Assembled at runtime so this test file holds no hex literal itself.
    const hex = ["#", "ff0000"].join("");
    const { status, output } = lintFixture(
      "hex.tsx",
      `export function Bad() {
  return <div title="x" data-color={"${hex}"} />;
}
`,
    );
    expect(status).not.toBe(0);
    expect(output).toContain("no-restricted-syntax");
  });

  it("accepts a clean .tsx file (Req 16.10)", () => {
    const { status, output } = lintFixture(
      "clean.tsx",
      `import { useEffect } from "react";
export function Good({ id }: { id: string }) {
  useEffect(() => {
    document.title = id;
  }, [id]);
  return <div>{id}</div>;
}
`,
    );
    expect(output).toBe("");
    expect(status).toBe(0);
  });
});

describe("type-check gate (Req 16.11)", () => {
  it("runs typecheck right after lint in the pre-commit hook (Req 16.11)", () => {
    const lines = readFileSync(join(root, ".husky", "pre-commit"), "utf8")
      .split("\n")
      .map((l) => l.trim());
    const lint = lines.indexOf("npm run lint");
    const typecheck = lines.indexOf("npm run typecheck");
    expect(lint).toBeGreaterThanOrEqual(0);
    expect(typecheck).toBe(lint + 1);
  });

  it("defines typecheck at the root and in every workspace (Req 16.11)", () => {
    const scriptOf = (rel: string): Record<string, string> =>
      JSON.parse(readFileSync(join(root, rel), "utf8")).scripts;
    expect(scriptOf("package.json").typecheck).toBe(
      "npm run typecheck -ws --if-present",
    );
    for (const ws of ["tokens", "engine", "ui", "app"]) {
      expect(scriptOf(`${ws}/package.json`).typecheck).toBe("tsc --noEmit");
    }
  });
});
