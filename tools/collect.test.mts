import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { cpSync, mkdtempSync, rmSync, symlinkSync, writeFileSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { readJson, root } from "./paths.mts";
import { initial } from "./state.mts";

test("a missing HEAD completes with pending reads while discovery errors stop the harvest", t => {
  const cwd = mkdtempSync(join(tmpdir(), "harvest-"));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  for (const path of ["package.json", "tools", "data", "docs", "LICENSE"]) {
    cpSync(join(root, path), join(cwd, path), { recursive: true });
  }
  for (const path of ["index", "node_modules"]) symlinkSync(join(root, path), join(cwd, path), "dir");
  mkdirSync(join(cwd, ".cache"));
  writeFileSync(join(cwd, "UPSTREAM"), execFileSync("git", ["rev-parse", "HEAD"], { cwd: root }));
  const state = initial();
  state.pending = [{ repo: "a/gone", pushed: "2026-12-19T00:00:00Z" }];
  state.seen["a/gone"] = { commit: "a".repeat(40), pushed: "2026-12-18T00:00:00Z",
    files: 0, skipped: [], candidates: [] };
  writeFileSync(join(cwd, ".cache/harvest.json"), JSON.stringify(state));
  writeFileSync(join(cwd, "mock.mjs"), `
    globalThis.fetch = async url => url.includes("search/") && !process.env.DENY
      ? Response.json({ items: [], total_count: 0, incomplete_results: false })
      : new Response(null, { status: 404 });
  `);
  const run = (deny?: string) => spawnSync(process.execPath,
    ["--import", "tsx", "--import", "./mock.mjs", "tools/collect.mts"], { cwd, encoding: "utf8",
      env: { ...process.env, RATTLE_UPSTREAM: root, GITHUB_TOKEN: "fixture", DENY: deny, HARVEST_PREVIOUS: "" } });
  const result = run();
  assert.equal(result.status, 0, result.stderr);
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
