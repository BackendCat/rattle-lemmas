import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { cpSync, mkdtempSync, rmSync, symlinkSync, writeFileSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test, { type TestContext } from "node:test";
import type { Queued } from "./candidates.mts";
import { readJson, root } from "./paths.mts";
import { reviewedAnswers } from "./review.mts";
import { initial, record } from "./state.mts";

function fixture(t: TestContext) {
  const cwd = mkdtempSync(join(tmpdir(), "harvest-"));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  for (const path of ["package.json", "tools", "data", "docs", "LICENSE", "UPSTREAM"]) {
    cpSync(join(root, path), join(cwd, path), { recursive: true });
  }
  for (const path of ["index", "node_modules"]) symlinkSync(join(root, path), join(cwd, path), "dir");
  mkdirSync(join(cwd, ".cache"));
  writeFileSync(join(cwd, "UPSTREAM"), execFileSync("git", ["rev-parse", "HEAD"], { cwd: root }));
  return cwd;
}

test("failed HEAD bodies and fixed-list lookups are isolated, search errors are fatal", t => {
  const cwd = fixture(t);
  const state = initial();
  state.pending = [{ repo: "a/gone", pushed: "2026-12-19T00:00:00Z" }];
  state.seen["a/gone"] = { commit: "a".repeat(40), pushed: "2026-12-18T00:00:00Z",
    files: 0, skipped: [], candidates: [] };
  const cache = join(cwd, ".cache/harvest.json");
  writeFileSync(cache, JSON.stringify(state));
  writeFileSync(join(cwd, "mock.mjs"), `
    globalThis.fetch = async url => {
      if (url.includes("search/") && !process.env.DENY)
        return Response.json({ items: [], total_count: 0, incomplete_results: false });
      if (url.includes("ari92p/")) return new Response(null, { status: 403 });
      if (url.includes("/commits/HEAD") || url.includes("bruce3401/"))
        return new Response(new ReadableStream({start(c) { c.error(new TypeError("terminated")); }}));
      return new Response(null, { status: 404 });
    };
  `);
  const run = (deny?: string) => spawnSync(process.execPath,
    ["--import", "tsx", "--import", "./mock.mjs", "tools/collect.mts"], { cwd, encoding: "utf8",
      env: { ...process.env, RATTLE_UPSTREAM: root, GITHUB_TOKEN: "fixture", DENY: deny, HARVEST_PREVIOUS: "" } });
  const result = run();
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stderr, /Skipped repository read: a\/gone/);
  assert.match(result.stdout, /missed lookups 2/);
  assert.deepEqual(readJson(join(cwd, ".cache/harvest-result.json")),
    { outcome: "partial", pending: 1, quarantined: 0 });
  execFileSync(process.execPath, ["--import", "tsx", "tools/numbers.mts", "--refresh"], { cwd });
  const body = execFileSync(process.execPath, ["--import", "tsx", "tools/harvest-pr.mts"], {
    cwd, encoding: "utf8", env: { ...process.env, REVIEW_URL: "https://example.org/evidence",
      GIT_DIR: execFileSync("git", ["rev-parse", "--absolute-git-dir"], { cwd: root, encoding: "utf8" }).trim() },
  });
  assert.match(body, /Partial scan.*1 pending/);
  assert.match(body, /Net families added relative to main/);
  assert.match(body, /normalized lengths\]\(https:\/\/example.org\/evidence\)/);
  const fatal = run("yes");
  assert.notEqual(fatal.status, 0);
  assert.match(fatal.stderr, /GitHub HTTP 404/);
  writeFileSync(join(cwd, ".cache/harvest.json"), '{"licenceVersion":1}');
  const invalid = run();
  assert.notEqual(invalid.status, 0);
  assert.match(invalid.stderr, /ZodError/);
});

test("cache eviction and a corrupt latest run both recover the preceding main workflow checkpoint", t => {
  const cwd = fixture(t);
  const state = { ...initial(), pending: [{ repo: "a/missing", pushed: "2026-12-19T00:00:00Z" }] };
  writeFileSync(join(cwd, "good.json"), JSON.stringify(state));
  writeFileSync(join(cwd, "gh"), `#!/bin/sh
    case "$1 $2" in
      'api repos/test/repo/actions/artifacts?per_page=100')
        printf '40\\t4\\tharvest-v2-4-1\\n60\\t6\\tharvest-v2-6-1\\n50\\t5\\tharvest-v2-5-1\\n' ;;
      'api repos/test/repo/actions/runs/6') echo .github/workflows/other.yml ;;
      'api repos/test/repo/actions/runs/'*) echo .github/workflows/harvest.yml ;;
      'run download')
        test "$4" = --name && test "$5" = "harvest-v2-$3-1" && test "$6" = --dir || exit 1
        case "$3" in
          4) cat good.json > "$7/harvest.json" ;;
          5) echo '{}' > "$7/harvest.json" ;;
          *) exit 1 ;;
        esac ;;
      *) exit 1 ;;
    esac
  `, { mode: 0o755 });
  const cache = join(cwd, ".cache/harvest.json");
  for (const corrupt of [false, true]) {
    if (corrupt) writeFileSync(cache, "{");
    const result = spawnSync(process.execPath, ["--import", "tsx", "tools/restore.mts"], {
      cwd, encoding: "utf8", env: { PATH: cwd + ":/usr/bin", GITHUB_REPOSITORY: "test/repo", CACHE_KEY: "harvest-v2-6-1" },
    });
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.stderr.includes("Actions cache"), corrupt);
    assert.match(result.stderr, /harvest-v2-6-1.*\n.*harvest-v2-5-1/);
    assert.deepEqual(readJson(cache), state);
  }
});

test("explicit review records the exact removal needed to reconcile an open proposal", t => {
  const cwd = fixture(t);
  const answers = reviewedAnswers();
  const row = answers[0];
  const state = initial();
  state.discovered = true;
  for (const { repo } of [row.source, ...row.witnesses]) {
    record(state, { repo, pushed: state.since }, { commit: null, files: 0, skipped: [], candidates: [] });
  }
  writeFileSync(join(cwd, ".cache/harvest.json"), JSON.stringify(state));
  cpSync(join(cwd, "data"), join(cwd, ".cache/previous"), { recursive: true });
  const run = (...args: string[]) => spawnSync(process.execPath, ["--import", "tsx", ...args], {
    cwd, encoding: "utf8", env: { ...process.env, RATTLE_UPSTREAM: root },
  });
  const result = run("tools/collect.mts", "--review-remove", row.fingerprint);
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(readJson(join(cwd, "data/answers.json")), answers.slice(1));
  assert.ok(!readJson<Queued[]>(join(cwd, "data/queue.json")).some(r => r.fingerprint === row.fingerprint));
  const checked = run("tools/check-proposal.mts");
  assert.equal(checked.status, 0, checked.stderr);
  writeFileSync(join(cwd, "data/review-removals.json"), "[]");
  const unrecorded = run("tools/check-proposal.mts");
  assert.notEqual(unrecorded.status, 0);
  assert.match(unrecorded.stderr, new RegExp("Unexplained removals.*" + row.fingerprint));
});
