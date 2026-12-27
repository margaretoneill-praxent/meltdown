/**
 * Spec Conformance Check fixture tests (Req 16.5, 16.8).
 *
 * Each test builds a throwaway repository in the OS temp directory, runs the
 * real `scripts/spec-conformance.mjs` against it with `--root`, and removes the
 * directory afterwards. The `tokens` workspace hosts these repo-level tests
 * because the product owner declined a new workspace for them. Only Node
 * built-ins are used.
 *
 * Fixture test files are generated through `testFile()` so the requirement IDs
 * used as fixture data never appear as test titles in this file.
 */
import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";

const checker = resolve(
  dirname(fileURLToPath(import.meta.url)),
  "..",
  "..",
  "scripts",
  "spec-conformance.mjs",
);

const created: string[] = [];
afterEach(() => {
  while (created.length) {
    rmSync(created.pop() as string, { recursive: true, force: true });
  }
});

function put(root: string, rel: string, content: string): void {
  const file = join(root, rel);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, content);
}

/** Vitest-style test file with one test per title. */
function testFile(...titles: string[]): string {
  return (
    titles.map((t) => `test(${JSON.stringify(t)}, () => {});`).join("\n") + "\n"
  );
}

/** A temp repo whose spec lists the given criterion IDs. */
function makeRepo(ids: string[]): string {
  const root = mkdtempSync(join(tmpdir(), "conformance-"));
  created.push(root);
  const lines = ids.map((id) => `${id} THE System SHALL do thing ${id}.`);
  put(
    root,
    ".kiro/specs/demo/requirements.md",
    `# Requirements\n\n#### Acceptance Criteria\n\n${lines.join("\n\n")}\n`,
  );
  return root;
}

function run(
  root: string,
  ...args: string[]
): { status: number | null; out: string } {
  const res = spawnSync("node", [checker, "--root", root, ...args], {
    encoding: "utf8",
  });
  return { status: res.status, out: `${res.stdout}${res.stderr}` };
}

describe("Spec Conformance Check fixtures (Req 16.5)", () => {
  it("passes with exit 0 when every criterion is traced by a test title (Req 16.5)", () => {
    const root = makeRepo(["1.1", "1.2"]);
    put(
      root,
      "pkg/a.test.ts",
      testFile("first behavior (Req 1.1)", "second behavior (Req 1.2)"),
    );
    const { status, out } = run(root);
    expect(out).toContain("spec-conformance: PASS");
    expect(out).toContain("0 missing, 0 stale references");
    expect(status).toBe(0);
  });

  it("fails and names the criterion when one has no traced test (Req 16.5)", () => {
    const root = makeRepo(["1.1", "1.2"]);
    put(root, "pkg/a.test.ts", testFile("only the first (Req 1.1)"));
    const { status, out } = run(root);
    expect(status).not.toBe(0);
    expect(out).toContain("1.2   MISSING");
    expect(out).toMatch(/FAIL: criteria with no traced test: 1\.2/);
    expect(out).toContain("merge blocked");
  });

  it("fails when a test title cites an ID that is not in the spec (Req 16.5)", () => {
    const root = makeRepo(["1.1"]);
    put(root, "pkg/a.test.ts", testFile("real (Req 1.1)", "typo (Req 7.7)"));
    const { status, out } = run(root);
    expect(status).not.toBe(0);
    expect(out).toMatch(/stale requirement references not in the spec: 7\.7/);
    expect(out).toContain("7.7 cited in pkg/a.test.ts");
  });

  it("expands ranges such as 5.1 to 5.5, with an en dash or hyphen, to every ID (Req 16.5)", () => {
    const root = makeRepo(["5.1", "5.2", "5.3", "5.4", "5.5", "5.6"]);
    put(
      root,
      "pkg/range.test.ts",
      testFile(
        "en dash range (Req 5.1\u20135.3)",
        "hyphen range (Requirements 5.4-5.5)",
      ),
    );
    const { status, out } = run(root);
    for (const id of ["5.1", "5.2", "5.3", "5.4", "5.5"]) {
      expect(out, id).toMatch(
        new RegExp(`${id.replace(".", "\\.")}\\s+traced`),
      );
    }
    expect(out).toMatch(/FAIL: criteria with no traced test: 5\.6$/m);
    expect(status).not.toBe(0);
  });

  it("traces criteria cited in a story file and in a validates annotation (Req 16.5)", () => {
    const root = makeRepo(["2.1", "2.2"]);
    put(root, "ui/Thing.stories.tsx", "// Req 2.1\nexport default {};\n");
    put(
      root,
      "pkg/prop.test.ts",
      `// **Validates: ${"Requirements"} 2.2**\n${testFile("a property")}`,
    );
    const { status, out } = run(root);
    expect(out).toContain("0 missing");
    expect(status).toBe(0);
  });

  it("honors an exemption and reports it in the output (Req 16.5)", () => {
    const root = makeRepo(["1.1", "1.2"]);
    put(root, "pkg/a.test.ts", testFile("traced (Req 1.1)"));
    put(root, "docs/design.md", "# Design\n");
    put(
      root,
      "scripts/spec-conformance-exemptions.json",
      JSON.stringify({
        exemptions: [
          {
            id: "1.2",
            reason: "Process rule, checked by review",
            verifiedBy: "docs/design.md",
          },
        ],
      }),
    );
    const { status, out } = run(root);
    expect(status).toBe(0);
    expect(out).toContain("1.2   exempt   docs/design.md");
    expect(out).toContain("Exemptions (verified by repository tooling");
    expect(out).toContain(
      "1.2: Process rule, checked by review [verified by docs/design.md]",
    );
    expect(out).toContain("1 exempt");
  });

  it("rejects an exemption whose verifying file or criterion does not exist (Req 16.5)", () => {
    const root = makeRepo(["1.1"]);
    put(root, "pkg/a.test.ts", testFile("traced (Req 1.1)"));
    put(
      root,
      "scripts/spec-conformance-exemptions.json",
      JSON.stringify({
        exemptions: [
          { id: "1.1", reason: "r", verifiedBy: "nowhere.md" },
          { id: "8.8", reason: "r", verifiedBy: "nowhere.md" },
        ],
      }),
    );
    const { status, out } = run(root);
    expect(status).not.toBe(0);
    expect(out).toContain('verifiedBy file "nowhere.md" does not exist');
    expect(out).toContain("8.8 names a requirement that is not in the spec");
  });

  it("ignores node_modules and build output when collecting traces (Req 16.5)", () => {
    const root = makeRepo(["1.1"]);
    put(root, "node_modules/dep/x.test.ts", testFile("vendored (Req 1.1)"));
    const { status, out } = run(root);
    expect(status).not.toBe(0);
    expect(out).toContain("1.1   MISSING");
  });

  it("exits 2 on an unknown option (Req 16.5)", () => {
    const root = makeRepo(["1.1"]);
    expect(run(root, "--bogus").status).toBe(2);
  });
});

describe("Spec Conformance Check --run-tests (Req 16.5, 16.8)", () => {
  /** A conformant repo whose npm scripts record that they ran and exit with the given codes. */
  function makeSuiteRepo(unitExit: number, e2eExit: number): string {
    const root = makeRepo(["1.1"]);
    put(root, "pkg/a.test.ts", testFile("traced (Req 1.1)"));
    put(
      root,
      "package.json",
      JSON.stringify({
        name: "fixture",
        private: true,
        scripts: { "test:unit": "node unit.mjs", "test:e2e": "node e2e.mjs" },
      }),
    );
    for (const [name, code] of [
      ["unit", unitExit],
      ["e2e", e2eExit],
    ] as const) {
      put(
        root,
        `${name}.mjs`,
        `import { writeFileSync } from "node:fs";\nwriteFileSync("${name}.ran", "1");\nprocess.exit(${code});\n`,
      );
    }
    return root;
  }

  it("runs the unit and e2e suites and passes when both pass (Req 16.5, 16.8)", () => {
    const root = makeSuiteRepo(0, 0);
    const { status, out } = run(root, "--run-tests");
    expect(out).toContain("running npm run test:unit");
    expect(out).toContain("running npm run test:e2e");
    expect(existsSync(join(root, "unit.ran"))).toBe(true);
    expect(existsSync(join(root, "e2e.ran"))).toBe(true);
    expect(status).toBe(0);
  });

  it("fails when the unit suite fails (Req 16.5, 16.8)", () => {
    const root = makeSuiteRepo(1, 0);
    const { status, out } = run(root, "--run-tests");
    expect(status).toBe(1);
    expect(out).toContain("FAIL: test:unit failed");
    expect(existsSync(join(root, "e2e.ran"))).toBe(false);
  });

  it("fails when the e2e suite fails (Req 16.5, 16.8)", () => {
    const root = makeSuiteRepo(0, 1);
    const { status, out } = run(root, "--run-tests");
    expect(status).toBe(1);
    expect(out).toContain("FAIL: test:e2e failed");
    expect(existsSync(join(root, "unit.ran"))).toBe(true);
  });

  it("does not run the suites without --run-tests (Req 16.5)", () => {
    const root = makeSuiteRepo(0, 0);
    const { status } = run(root);
    expect(status).toBe(0);
    expect(existsSync(join(root, "unit.ran"))).toBe(false);
  });

  it("skips the suites and blocks when the conformance check itself fails (Req 16.5)", () => {
    const root = makeSuiteRepo(0, 0);
    put(root, "pkg/stale.test.ts", testFile("typo (Req 9.9)"));
    const { status, out } = run(root, "--run-tests");
    expect(status).toBe(1);
    expect(out).toContain("merge blocked");
    expect(existsSync(join(root, "unit.ran"))).toBe(false);
  });
});
