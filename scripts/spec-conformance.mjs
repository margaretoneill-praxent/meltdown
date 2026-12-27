#!/usr/bin/env node
/**
 * Spec Conformance Check (pre-merge gate, Requirements 16.5, 16.8).
 *
 * Verifies that every acceptance criterion in `.kiro/specs/<spec>/requirements.md`
 * is traced by at least one test, and that no test cites a requirement that does
 * not exist. A "trace" is a requirement ID cited in a test title (Vitest
 * describe/it/test, Playwright test/test.describe) or in a
 * `**Validates: Requirements x.y**` comment, or anywhere in a Storybook story
 * file (`*.stories.tsx`). Recognized formats: `Req 8.3`, `Req 8.1, 8.4`,
 * `Requirement 8.3`, `Requirements 5.1-5.5` and `5.1–5.5` (hyphen or en dash).
 *
 * Criteria verified by repository tooling rather than test names are listed in
 * `scripts/spec-conformance-exemptions.json`; each entry must name a reason and
 * an existing file or gate that verifies it. Exemptions are reported on every run.
 *
 * Usage:
 *   bash scripts/spec-conformance.sh [--root <dir>] [--run-tests]
 *
 * --root <dir>   Repository root to check (default: the repository containing this script).
 * --run-tests    Also run `npm run test:unit` and then `npm run test:e2e`; fail if
 *                either fails. The suites are skipped when the traceability check
 *                has already failed, because the merge is blocked either way.
 *
 * How it runs: two husky hooks run `bash scripts/spec-conformance.sh --run-tests`:
 *   - `.husky/pre-merge-commit` runs on every local merge that creates a merge
 *     commit (`git merge --no-ff`, or any non-fast-forward merge), including a
 *     merge into `main`. A failing check aborts the merge commit.
 *   - `.husky/pre-push` runs the same command only when a push targets
 *     `refs/heads/main`; pushes to other branches skip it.
 * A fast-forward merge creates no merge commit, so git skips pre-merge-commit;
 * the pre-push hook still covers pushing that result to `main`. Git has no
 * local server-side merge hook; once the repo is on GitHub, a CI job should run
 * the same command on pull requests toward `main`.
 *
 * Exit codes: 0 conformant, 1 gaps / stale references / failing suites, 2 usage error.
 */
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const SKIP_DIRS = new Set([
  "node_modules",
  "dist",
  ".git",
  "test-results",
  "playwright-report",
  "storybook-static",
  "coverage",
]);
const TEST_FILE = /\.(test|spec)\.(ts|tsx|mts|js|jsx|mjs)$/;
const STORY_FILE = /\.stories\.(ts|tsx|js|jsx)$/;

const ID = "\\d+\\.\\d+";
const ITEM = `${ID}(?:\\s*[-\\u2013\\u2014]\\s*(?:${ID}|\\d+))?`;
const REF_LIST = new RegExp(
  `\\bReq(?:uirements?)?\\b\\.?:?\\s*(${ITEM}(?:\\s*(?:,|;|&|\\band\\b)\\s*${ITEM})*)`,
  "gi",
);
const VALIDATES = new RegExp(
  `Validates:\\s*Requirements?\\s+(${ITEM}(?:\\s*(?:,|;|&|\\band\\b)\\s*${ITEM})*)`,
  "gi",
);

function parseArgs(argv) {
  const opts = { root: null, runTests: false };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--run-tests") opts.runTests = true;
    else if (argv[i] === "--root" && argv[i + 1])
      opts.root = resolve(argv[++i]);
    else throw new Error(`Unknown or incomplete argument: ${argv[i]}`);
  }
  return opts;
}

function walk(dir, out = []) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (!SKIP_DIRS.has(entry.name)) walk(join(dir, entry.name), out);
    } else out.push(join(dir, entry.name));
  }
  return out;
}

/** Acceptance criterion IDs from every `.kiro/specs/*\/requirements.md`. */
export function parseSpecIds(root) {
  const specsDir = join(root, ".kiro", "specs");
  const ids = new Map(); // id -> spec dir name
  if (!existsSync(specsDir)) return ids;
  for (const spec of readdirSync(specsDir, { withFileTypes: true })) {
    const file = join(specsDir, spec.name, "requirements.md");
    if (!spec.isDirectory() || !existsSync(file)) continue;
    for (const line of readFileSync(file, "utf8").split("\n")) {
      // Criterion lines start with their ID (for example `8.3 THE ...`). Any
      // wording is accepted so a criterion is never silently dropped.
      const m = /^(\d+\.\d+)\s+\S/.exec(line);
      if (m) ids.set(m[1], spec.name);
    }
  }
  return ids;
}

/** Expand "5.1-5.5", "5.1–5", "8.3" into individual IDs. */
export function expandItem(item) {
  const m = new RegExp(
    `^(\\d+)\\.(\\d+)\\s*[-\\u2013\\u2014]\\s*(?:(\\d+)\\.)?(\\d+)$`,
  ).exec(item.trim());
  if (!m) return [item.trim()];
  const [, major, lo, endMajor, hi] = m;
  if (endMajor && endMajor !== major)
    return [`${major}.${lo}`, `${endMajor}.${hi}`];
  const out = [];
  for (let n = Number(lo); n <= Number(hi); n++) out.push(`${major}.${n}`);
  return out;
}

export function idsFromText(text, regex = REF_LIST) {
  const found = new Set();
  for (const m of text.matchAll(new RegExp(regex.source, regex.flags))) {
    for (const item of m[1].split(/\s*(?:,|;|&|\band\b)\s*/i)) {
      for (const id of expandItem(item)) found.add(id);
    }
  }
  return found;
}

/** String-literal titles (first argument) of describe/it/test calls, including `+` concatenations. */
export function extractTitles(source) {
  const titles = [];
  const call = /\b(?:describe|it|test)(?:\.\w+)*\s*\(\s*/g;
  const literal = /(["'`])((?:\\.|(?!\1)[^\\])*)\1/y;
  let m;
  while ((m = call.exec(source))) {
    let pos = call.lastIndex;
    let title = "";
    for (;;) {
      literal.lastIndex = pos;
      const lit = literal.exec(source);
      if (!lit) break;
      title += lit[2];
      pos = literal.lastIndex;
      const plus = /\s*\+\s*/y;
      plus.lastIndex = pos;
      if (!plus.exec(source)) break;
      pos = plus.lastIndex;
    }
    if (title) titles.push(title);
  }
  return titles;
}

function collectTraces(root) {
  const traces = new Map(); // id -> Set<relative file>
  const add = (ids, file) => {
    for (const id of ids) {
      if (!traces.has(id)) traces.set(id, new Set());
      traces.get(id).add(file);
    }
  };
  for (const abs of walk(root)) {
    const rel = relative(root, abs).split("\\").join("/");
    const isTest = TEST_FILE.test(rel);
    const isStory = STORY_FILE.test(rel);
    if (!isTest && !isStory) continue;
    const source = readFileSync(abs, "utf8");
    if (isStory) add(idsFromText(source), rel);
    else {
      for (const title of extractTitles(source)) add(idsFromText(title), rel);
      add(idsFromText(source, VALIDATES), rel);
    }
  }
  return traces;
}

function loadExemptions(root, specIds, problems) {
  const file = join(root, "scripts", "spec-conformance-exemptions.json");
  if (!existsSync(file)) return new Map();
  const exemptions = new Map();
  let data;
  try {
    data = JSON.parse(readFileSync(file, "utf8"));
  } catch (e) {
    problems.push(`Exemptions file is not valid JSON: ${e.message}`);
    return exemptions;
  }
  for (const entry of data.exemptions ?? []) {
    const { id, reason, verifiedBy } = entry;
    if (!id || !reason || !verifiedBy) {
      problems.push(
        `Exemption ${JSON.stringify(id)} needs "id", "reason" and "verifiedBy".`,
      );
    } else if (!specIds.has(id)) {
      problems.push(
        `Exemption for ${id} names a requirement that is not in the spec.`,
      );
    } else if (!existsSync(join(root, verifiedBy))) {
      problems.push(
        `Exemption for ${id}: verifiedBy file "${verifiedBy}" does not exist.`,
      );
    } else exemptions.set(id, entry);
  }
  return exemptions;
}

const byId = (a, b) => {
  const [a1, a2] = a.split(".").map(Number);
  const [b1, b2] = b.split(".").map(Number);
  return a1 - b1 || a2 - b2;
};

export function check(root) {
  const problems = [];
  const specIds = parseSpecIds(root);
  if (specIds.size === 0)
    problems.push(
      "No acceptance criteria found under .kiro/specs/*/requirements.md.",
    );
  const traces = collectTraces(root);
  const exemptions = loadExemptions(root, specIds, problems);

  const missing = [...specIds.keys()]
    .filter((id) => !traces.has(id) && !exemptions.has(id))
    .sort(byId);
  const stale = [...traces.keys()].filter((id) => !specIds.has(id)).sort(byId);
  return { specIds, traces, exemptions, missing, stale, problems };
}

function report(root, r) {
  const lines = [];
  const sorted = [...r.specIds.keys()].sort(byId);
  lines.push(`spec-conformance: ${sorted.length} criteria, root ${root}`);
  for (const id of sorted) {
    const files = r.traces.get(id);
    if (files)
      lines.push(`  ${id.padEnd(5)} traced   ${[...files].sort().join(", ")}`);
    else if (r.exemptions.has(id))
      lines.push(
        `  ${id.padEnd(5)} exempt   ${r.exemptions.get(id).verifiedBy}`,
      );
    else lines.push(`  ${id.padEnd(5)} MISSING`);
  }
  if (r.exemptions.size) {
    lines.push("Exemptions (verified by repository tooling, not test names):");
    for (const [id, e] of [...r.exemptions].sort((a, b) => byId(a[0], b[0]))) {
      lines.push(`  ${id}: ${e.reason} [verified by ${e.verifiedBy}]`);
    }
  }
  const traced = sorted.filter((id) => r.traces.has(id)).length;
  lines.push(
    `Summary: ${traced} traced, ${r.exemptions.size} exempt, ${r.missing.length} missing, ${r.stale.length} stale references`,
  );
  for (const p of r.problems) lines.push(`ERROR: ${p}`);
  if (r.missing.length)
    lines.push(`FAIL: criteria with no traced test: ${r.missing.join(", ")}`);
  if (r.stale.length) {
    lines.push(
      `FAIL: stale requirement references not in the spec: ${r.stale.join(", ")}`,
    );
    for (const id of r.stale)
      lines.push(`  ${id} cited in ${[...r.traces.get(id)].sort().join(", ")}`);
  }
  return lines.join("\n");
}

function runSuite(root, script) {
  console.log(`spec-conformance: running npm run ${script}`);
  const res = spawnSync("npm", ["run", script], {
    cwd: root,
    stdio: "inherit",
  });
  return res.status === 0;
}

function main() {
  let opts;
  try {
    opts = parseArgs(process.argv.slice(2));
  } catch (e) {
    console.error(`spec-conformance: ${e.message}`);
    process.exit(2);
  }
  const root =
    opts.root ?? resolve(dirname(fileURLToPath(import.meta.url)), "..");
  const r = check(root);
  console.log(report(root, r));
  let ok = !r.missing.length && !r.stale.length && !r.problems.length;
  if (opts.runTests && !ok) {
    console.log(
      "spec-conformance: skipping test suites, the check already failed",
    );
  } else if (opts.runTests) {
    const unit = runSuite(root, "test:unit");
    const e2e = unit && runSuite(root, "test:e2e");
    if (!unit || !e2e) {
      console.log(`FAIL: ${unit ? "test:e2e" : "test:unit"} failed`);
      ok = false;
    }
  }
  console.log(
    ok ? "spec-conformance: PASS" : "spec-conformance: FAIL (merge blocked)",
  );
  process.exit(ok ? 0 : 1);
}

if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
)
  main();
