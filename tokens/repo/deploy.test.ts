/**
 * Build and deploy script tests (Req 17.1 to 17.5, 16.3).
 *
 * `scripts/deploy.sh` runs against a throwaway git repository in the OS temp
 * directory. A stub `aws` executable placed first on PATH records its arguments
 * to a log file, so no real AWS call can happen. The script's test-only env
 * overrides (`DEPLOY_ROOT`, `DEPLOY_CHECK_CMD`, `DEPLOY_BUILD_CMD`) replace the
 * real lint, typecheck, unit test, and build steps. Only Node built-ins are
 * used.
 */
import { spawnSync } from "node:child_process";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, extname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const deployScript = join(repoRoot, "scripts", "deploy.sh");

const PROFILE = "meltdown-deploy";
const BUCKET = "meltdown-app-mao";
const DISTRIBUTION_ID = "E1HXBV75LT0161";
const IMMUTABLE = "public, max-age=31536000, immutable";

const created: string[] = [];
afterEach(() => {
  while (created.length) {
    rmSync(created.pop() as string, { recursive: true, force: true });
  }
});

interface Fixture {
  root: string;
  awsLog: string;
  binDir: string;
}

function git(root: string, ...args: string[]): void {
  const r = spawnSync(
    "git",
    ["-c", "user.name=Fixture", "-c", "user.email=fixture", ...args],
    { cwd: root, encoding: "utf8" },
  );
  if (r.status !== 0) throw new Error(`git ${args.join(" ")}: ${r.stderr}`);
}

/** Clean git repo on `main` with a stub `aws` that logs its arguments. */
function makeFixture(branch = "main"): Fixture {
  const root = mkdtempSync(join(tmpdir(), "deploy-"));
  created.push(root);
  const binDir = join(root, ".stub-bin");
  const awsLog = join(root, ".aws-calls.log");
  mkdirSync(binDir);
  const stub = join(binDir, "aws");
  writeFileSync(stub, `#!/bin/bash\n( IFS='|'; echo "$*" ) >> "${awsLog}"\n`);
  chmodSync(stub, 0o755);
  writeFileSync(
    join(root, ".gitignore"),
    ".stub-bin/\n.aws-calls.log\napp/dist/\n",
  );
  writeFileSync(join(root, "README.md"), "fixture\n");
  git(root, "init", "-q", "-b", "main");
  git(root, "add", ".gitignore", "README.md");
  git(root, "commit", "-q", "-m", "init");
  if (branch !== "main") git(root, "checkout", "-q", "-b", branch);
  return { root, awsLog, binDir };
}

const OK_CHECKS = "true";
const OK_BUILD =
  "mkdir -p app/dist/assets && echo '<html></html>' > app/dist/index.html && echo 'x' > app/dist/assets/x.js";

function run(
  fx: Fixture,
  opts: {
    args?: string[];
    checks?: string;
    build?: string;
  } = {},
) {
  const r = spawnSync("bash", [deployScript, ...(opts.args ?? [])], {
    cwd: fx.root,
    encoding: "utf8",
    env: {
      ...process.env,
      PATH: `${fx.binDir}:${process.env.PATH ?? ""}`,
      DEPLOY_ROOT: fx.root,
      DEPLOY_CHECK_CMD: opts.checks ?? OK_CHECKS,
      DEPLOY_BUILD_CMD: opts.build ?? OK_BUILD,
    },
  });
  const calls = existsSync(fx.awsLog)
    ? readFileSync(fx.awsLog, "utf8").split("\n").filter(Boolean)
    : [];
  return { status: r.status, out: `${r.stdout}${r.stderr}`, calls };
}

const syncAssets = [
  "s3",
  "sync",
  "app/dist/assets",
  `s3://${BUCKET}/assets`,
  "--cache-control",
  IMMUTABLE,
  "--profile",
  PROFILE,
].join("|");
const syncRest = [
  "s3",
  "sync",
  "app/dist",
  `s3://${BUCKET}`,
  "--exclude",
  "assets/*",
  "--cache-control",
  "no-cache",
  "--delete",
  "--profile",
  PROFILE,
].join("|");
const syncCleanup = [
  "s3",
  "sync",
  "app/dist/assets",
  `s3://${BUCKET}/assets`,
  "--delete",
  "--cache-control",
  IMMUTABLE,
  "--profile",
  PROFILE,
].join("|");
const invalidate = [
  "cloudfront",
  "create-invalidation",
  "--distribution-id",
  DISTRIBUTION_ID,
  "--paths",
  "/*",
  "--profile",
  PROFILE,
].join("|");

describe("root build script (Req 17.1)", () => {
  it("delegates to the app build, which writes app/dist (Req 17.1)", () => {
    const pkg = JSON.parse(
      readFileSync(join(repoRoot, "package.json"), "utf8"),
    );
    expect(pkg.scripts.build).toBe("npm run build -w @meltdown/app");
    const app = JSON.parse(
      readFileSync(join(repoRoot, "app", "package.json"), "utf8"),
    );
    expect(app.scripts.build).toContain("vite build");
  });

  it("provides the root deploy script that runs scripts/deploy.sh (Req 17.2)", () => {
    const pkg = JSON.parse(
      readFileSync(join(repoRoot, "package.json"), "utf8"),
    );
    expect(pkg.scripts.deploy).toBe("bash scripts/deploy.sh");
    expect(existsSync(deployScript)).toBe(true);
  });
});

describe("deploy guards make no AWS call (Req 17.3)", () => {
  it("refuses when not on main (Req 17.3)", () => {
    const fx = makeFixture("feature");
    const r = run(fx);
    expect(r.status).not.toBe(0);
    expect(r.out).toMatch(/main/);
    expect(r.calls).toEqual([]);
  });

  it("refuses with uncommitted changes (Req 17.3)", () => {
    const fx = makeFixture();
    writeFileSync(join(fx.root, "README.md"), "changed\n");
    const r = run(fx);
    expect(r.status).not.toBe(0);
    expect(r.out).toMatch(/uncommitted/i);
    expect(r.calls).toEqual([]);
  });

  it("stops when a check step fails (Req 17.3)", () => {
    const fx = makeFixture();
    const r = run(fx, { checks: "exit 1" });
    expect(r.status).not.toBe(0);
    expect(r.calls).toEqual([]);
  });

  it("stops when the build fails (Req 17.3)", () => {
    const fx = makeFixture();
    const r = run(fx, { build: "exit 1" });
    expect(r.status).not.toBe(0);
    expect(r.calls).toEqual([]);
  });

  it("stops when app/dist/index.html is missing (Req 17.3)", () => {
    const fx = makeFixture();
    const r = run(fx, { build: "mkdir -p app/dist/assets" });
    expect(r.status).not.toBe(0);
    expect(r.out).toMatch(/index\.html/);
    expect(r.calls).toEqual([]);
  });

  it("does not run the build when the checks fail (Req 17.3)", () => {
    const fx = makeFixture();
    run(fx, { checks: "exit 1" });
    expect(existsSync(join(fx.root, "app", "dist"))).toBe(false);
  });
});

describe("deploy success path (Req 17.2, 17.4)", () => {
  it("makes exactly the four AWS calls in order with exact arguments (Req 17.2, 17.4)", () => {
    const fx = makeFixture();
    const r = run(fx);
    expect(r.status).toBe(0);
    expect(r.calls).toEqual([syncAssets, syncRest, syncCleanup, invalidate]);
    expect(r.out).toContain("https://da0fgxad3lue8.cloudfront.net");
  });

  it("uploads hashed assets with the immutable header and the rest with no-cache (Req 17.4)", () => {
    const fx = makeFixture();
    const r = run(fx);
    expect(r.calls[0]).toContain(IMMUTABLE);
    expect(r.calls[1]).toContain("no-cache");
    expect(r.calls[1]).toContain("--exclude|assets/*");
    expect(r.calls[1]).toContain("--delete");
  });

  it("deletes stale assets only after index.html is switched (Req 17.2)", () => {
    const fx = makeFixture();
    const r = run(fx);
    expect(r.calls[0]).not.toContain("--delete");
    expect(r.calls.indexOf(syncCleanup)).toBeGreaterThan(
      r.calls.indexOf(syncRest),
    );
  });

  it("uses only the meltdown-deploy profile on every call (Req 17.2, 17.5)", () => {
    const fx = makeFixture();
    const r = run(fx);
    for (const call of r.calls) {
      expect(call).toContain(`--profile|${PROFILE}`);
    }
  });
});

describe("deploy --dry-run (Req 17.2, 17.3)", () => {
  it("adds --dryrun to each sync and never invalidates (Req 17.2)", () => {
    const fx = makeFixture();
    const r = run(fx, { args: ["--dry-run"] });
    expect(r.status).toBe(0);
    expect(r.calls).toEqual([
      `${syncAssets}|--dryrun`,
      `${syncRest}|--dryrun`,
      `${syncCleanup}|--dryrun`,
    ]);
    expect(r.out).toContain("create-invalidation");
    expect(r.out).toContain(DISTRIBUTION_ID);
  });

  it("still enforces the guards and the build (Req 17.3)", () => {
    const fx = makeFixture("feature");
    const r = run(fx, { args: ["--dry-run"] });
    expect(r.status).not.toBe(0);
    expect(r.calls).toEqual([]);
  });
});

describe("no AWS credentials or CI deploys in the repo (Req 17.5)", () => {
  const skipDirs = new Set(["node_modules", "dist", ".git"]);
  const binaryExts = new Set([
    ".png",
    ".jpg",
    ".jpeg",
    ".gif",
    ".webp",
    ".ico",
    ".woff",
    ".woff2",
    ".ttf",
  ]);

  /** Tracked plus untracked-but-not-ignored files (ignored local logs are not repo content). */
  function walk(dir: string): string[] {
    const r = spawnSync(
      "git",
      ["ls-files", "--cached", "--others", "--exclude-standard", "-z"],
      { cwd: dir, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 },
    );
    if (r.status !== 0) throw new Error(`git ls-files failed: ${r.stderr}`);
    return r.stdout
      .split("\0")
      .filter(Boolean)
      .filter((rel) => !rel.split("/").some((p) => skipDirs.has(p)))
      .map((rel) => join(dir, rel))
      .filter(
        (f) =>
          existsSync(f) &&
          statSync(f).isFile() &&
          !binaryExts.has(extname(f).toLowerCase()),
      );
  }

  it("contains no AWS access key pattern in any file (Req 17.5)", () => {
    // Built from fragments so this file does not match its own scan.
    const keyId = new RegExp("(?:AK" + "IA|AS" + "IA)[0-9A-Z]{16}");
    const secret = new RegExp(
      "aws_secret" + "_access_key\\s*[=:]\\s*['\"]?[A-Za-z0-9/+]{20,}",
      "i",
    );
    const offenders = walk(repoRoot).filter((f) => {
      const text = readFileSync(f, "utf8");
      return keyId.test(text) || secret.test(text);
    });
    expect(offenders).toEqual([]);
  });

  it("has no CI workflow that runs deploy (Req 17.5)", () => {
    const ciFiles = [
      ".gitlab-ci.yml",
      ".travis.yml",
      "Jenkinsfile",
      "azure-pipelines.yml",
      "bitbucket-pipelines.yml",
    ].map((f) => join(repoRoot, f));
    for (const dir of [".github/workflows", ".circleci"]) {
      const full = join(repoRoot, dir);
      if (existsSync(full)) {
        for (const f of readdirSync(full)) ciFiles.push(join(full, f));
      }
    }
    const offenders = ciFiles.filter(
      (f) =>
        existsSync(f) &&
        /deploy|aws |s3 sync|cloudfront/i.test(readFileSync(f, "utf8")),
    );
    expect(offenders).toEqual([]);
  });

  it("references AWS only by profile, bucket, and distribution ID in deploy.sh (Req 17.5)", () => {
    const text = readFileSync(deployScript, "utf8");
    expect(text).toContain(`PROFILE=${PROFILE}`);
    expect(text).toContain(`BUCKET=${BUCKET}`);
    expect(text).toContain(`DISTRIBUTION_ID=${DISTRIBUTION_ID}`);
  });
});
