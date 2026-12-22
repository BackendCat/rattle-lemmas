import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { cpSync, mkdtempSync, rmSync, symlinkSync, writeFileSync, mkdirSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test, { type TestContext } from "node:test";
import type { Queued } from "./candidates.mts";
import { readJson, root } from "./paths.mts";
import { reviewedAnswers, type Witness } from "./review.mts";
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
      if (url.includes("repos/")) return Response.json({
        full_name: url.split("repos/")[1], private: false, pushed_at: "2026-12-16T00:00:00Z" });
      return new Response(null, { status: 404 });
    };
  `);
  const run = (deny?: string, ...args: string[]) => spawnSync(process.execPath,
    ["--import", "tsx", "--import", "./mock.mjs", "tools/collect.mts", ...args], { cwd, encoding: "utf8",
      env: { ...process.env, RATTLE_UPSTREAM: root, GITHUB_TOKEN: "fixture", DENY: deny } });
  const result = run();
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stderr, /Skipped repository read: a\/gone/);
  const counts = () => readJson<{ missed: number; pending: number; baselineFingerprints: number }>(
    join(cwd, ".cache/harvest-result.json"));
  assert.equal(counts().pending, 1);
  assert.equal(counts().missed, 2);
  const fatal = run("yes");
  assert.notEqual(fatal.status, 0);
  assert.match(fatal.stderr, /GitHub HTTP 404/);
  for (const stale of ["{", JSON.stringify({ ...state, baseline: ["1".repeat(64)] })]) {
    writeFileSync(cache, stale);
    const weekly = run(undefined, "--weekly");
    assert.equal(weekly.status, 0, weekly.stderr);
    assert.equal(readFileSync(cache, "utf8"), stale);
    assert.equal(counts().pending, 0);
    assert.equal(counts().missed, 2);
    assert.equal(counts().baselineFingerprints, initial().baseline.length);
    assert.deepEqual(readJson(join(cwd, ".cache/harvest-review.json")), []);
    for (const file of ["queue", "harvest-witnesses", "harvest-summary"]) {
      assert.deepEqual(readFileSync(join(cwd, "data", file + ".json")), readFileSync(join(root, "data", file + ".json")));
    }
  }
});

test("review requires real additions and refuses a changed committed field", t => {
  const cwd = fixture(t);
  const git = join(cwd, "git");
  mkdirSync(join(cwd, "base"));
  cpSync(join(cwd, "data"), join(cwd, "base/data"), { recursive: true });
  writeFileSync(git, '#!/bin/sh\ncat "base/${2#HEAD:}"\n', { mode: 0o755 });
  const body = () => spawnSync(process.execPath, ["--import", "tsx", "tools/harvest-pr.mts"], {
    cwd, encoding: "utf8", env: { ...process.env, PATH: cwd + ":/usr/bin", REVIEW_URL: "https://example.org/evidence" },
  });
  assert.match(body().stderr, /Expected only additions/);
  const queue = join(cwd, "data/queue.json");
  const rows = readJson<Queued[]>(queue);
  const saved = join(cwd, "data/harvest-witnesses.json");
  writeFileSync(saved, JSON.stringify([...readJson<unknown[]>(saved), { fingerprint: rows[0].fingerprint,
    source: { ...rows[0].source, repo: "new/repo" } }], null, 2) + "\n");
  const result = body();
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /Net families added relative to main \| 0/);
  assert.match(result.stdout, /Additional locations for existing families \| 1/);
  assert.match(result.stdout, /normalized lengths\]\(https:\/\/example.org\/evidence\)/);
  writeFileSync(queue, readFileSync(queue, "utf8").replace("[\n", "[ \n"));
  assert.match(body().stderr, /Changed committed rows/);
  rows[0].owners++;
  writeFileSync(queue, JSON.stringify(rows, null, 2) + "\n");
  assert.match(body().stderr, /Changed committed rows/);
});

test("explicit review records an exact removal after a complete local scan", t => {
  const cwd = fixture(t);
  const answers = reviewedAnswers();
  const row = answers[0];
  const state = initial();
  state.discovered = true;
  const extra = readJson<Witness[]>(join(cwd, "data/harvest-witnesses.json")).filter(w => w.fingerprint === row.fingerprint);
  for (const { repo } of [row.source, ...row.witnesses, ...extra.map(w => w.source)]) {
    record(state, { repo, pushed: state.since }, { commit: null, files: 0, skipped: [], candidates: [] });
  }
  writeFileSync(join(cwd, ".cache/harvest.json"), JSON.stringify(state));
  const run = (...args: string[]) => spawnSync(process.execPath, ["--import", "tsx", ...args], {
    cwd, encoding: "utf8", env: { ...process.env, RATTLE_UPSTREAM: root },
  });
  const result = run("tools/collect.mts", "--review-remove", row.fingerprint);
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(readJson(join(cwd, "data/answers.json")), answers.slice(1));
  assert.ok(!readJson<Queued[]>(join(cwd, "data/queue.json")).some(r => r.fingerprint === row.fingerprint));
  assert.ok(readJson<string[]>(join(cwd, "data/review-removals.json")).includes(row.fingerprint));
});

test("only an explicit complete local review can replace a withheld queue row", t => {
  const cwd = fixture(t);
  const queue = join(cwd, "data/queue.json");
  const state = initial();
  const fingerprint = "f".repeat(64);
  const sources = ["a", "b"].map(owner => ({
    repo: owner + "/repo", commit: "c".repeat(40), line: 1, path: "Test.antt", licence: "MIT",
  }));
  const row = { fingerprint, source: { ...sources[0], licence: null }, status: "link-only",
    statement: null, owners: 2, witnesses: sources.slice(1) };
  writeFileSync(queue, JSON.stringify([row]));
  for (const [i, source] of sources.entries()) {
    record(state, { repo: source.repo, pushed: state.since }, { commit: source.commit, files: 1, skipped: [],
      candidates: [{ source, fingerprint, length: i + 1, proof: String(i).repeat(64), statement: "permitted" }] });
  }
  const run = (...args: string[]) => {
    writeFileSync(join(cwd, ".cache/harvest.json"), JSON.stringify(state));
    return spawnSync(process.execPath, ["--import", "tsx", "tools/collect.mts", ...args, "--review-update", fingerprint],
      { cwd, encoding: "utf8", env: { ...process.env, RATTLE_UPSTREAM: root } });
  };
  assert.match(run().stderr, /complete scan/);
  state.discovered = true;
  assert.notEqual(run("--weekly").status, 0);
  assert.deepEqual(readJson(queue), [row]);
  const result = run();
  assert.equal(result.status, 0, result.stderr);
  assert.equal(readJson<Queued[]>(queue)[0].statement, "permitted");
});

test("fixed-list recovery reads a push before the new cursor and retains unresolved witnesses", t => {
  const cwd = fixture(t);
  const repo = "ari92p/rattle-arm64";
  const row = { ...reviewedAnswers()[0], witnesses: [], source: { ...reviewedAnswers()[0].source, repo } };
  writeFileSync(join(cwd, "data/queue.json"), JSON.stringify([row]));
  const cache = join(cwd, ".cache/harvest.json");
  const state = initial();
  state.since = "2026-12-19T00:00:00Z";
  record(state, { repo, pushed: "2026-12-18T00:00:00Z" },
    { commit: "a".repeat(40), files: 0, skipped: [], candidates: [] });
  writeFileSync(cache, JSON.stringify(state));
  writeFileSync(join(cwd, "mock.mjs"), `
    globalThis.fetch = async url => {
      if (url.includes("search/")) return Response.json({ items: [], total_count: 0, incomplete_results: false });
      if (url.endsWith("commits/HEAD")) {
        console.log("read HEAD");
        return new Response("a".repeat(40));
      }
      if (url.endsWith("${repo}")) {
        if (process.env.FAIL) return new Response(null, { status: Number(process.env.FAIL) });
        return Response.json({ full_name: "${repo}", pushed_at: "2026-12-20T00:00:00Z", private: false });
      }
      return new Response(null, { status: 404 });
    };
  `);
  const run = (fail?: string, ...args: string[]) => spawnSync(process.execPath,
    ["--import", "tsx", "--import", "./mock.mjs", "tools/collect.mts", ...args], { cwd, encoding: "utf8",
      env: { ...process.env, RATTLE_UPSTREAM: root, GITHUB_TOKEN: "fixture", FAIL: fail } });
  for (const status of ["403", "404"]) {
    const result = run(status);
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /Harvest partial/);
    assert.match(run(undefined, "--review-remove", row.fingerprint).stderr, /complete scan/);
  }
  const result = run();
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /read HEAD/);
  assert.match(result.stdout, /Harvest complete/);
  assert.equal(readJson<typeof state>(cache).seen[repo].pushed, "2026-12-20T00:00:00Z");
});

test("invalid timestamps never replace a valid checkpoint or seed an unreadable one", t => {
  const cwd = fixture(t);
  const cache = join(cwd, ".cache/harvest.json");
  const pushed = "2026-12-18T00:00:00.000Z";
  const repo = "a/test";
  const rev = readFileSync(join(cwd, "UPSTREAM"), "utf8").trim();
  mkdirSync(join(cwd, "clones"));
  symlinkSync(root, join(cwd, "clones/a__test"));
  writeFileSync(join(cwd, "sample.json"), JSON.stringify([{ repo, pushed, rev }]));
  writeFileSync(join(cwd, "mock.mjs"), `
    globalThis.fetch = async url => url.includes("search/") ? Response.json({
      items: [{ full_name: "${repo}", private: false, pushed_at: "${pushed}" }],
      total_count: 1, incomplete_results: false
    }) : new Response(null, { status: 404 });
  `);
  const run = (...args: string[]) => spawnSync(process.execPath,
    ["--import", "tsx", "--import", "./mock.mjs", "tools/collect.mts", ...args], { cwd, encoding: "utf8",
      env: { ...process.env, RATTLE_UPSTREAM: root, GITHUB_TOKEN: "fixture" } });
  assert.notEqual(run("--seed", cwd).status, 0);
  assert.throws(() => readFileSync(cache), /ENOENT/);
  const state = initial();
  record(state, { repo, pushed: state.since }, { commit: rev, files: 0, skipped: [], candidates: [] });
  const before = JSON.stringify(state);
  writeFileSync(cache, before);
  assert.notEqual(run().status, 0);
  assert.equal(readFileSync(cache, "utf8"), before);
});
