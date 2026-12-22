import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { root } from "./paths.mts";

const harvest = readFileSync(join(root, ".github/workflows/harvest.yml"), "utf8");
const writer = harvest.split("\n  write:\n")[1].split("run: |\n").at(-1)!;

function write(env: Record<string, string | undefined>) {
  const dir = mkdtempSync(join(tmpdir(), "runner temp-"));
  mkdirSync(join(dir, "proposal"));
  const result = spawnSync("/bin/bash", ["-eo", "pipefail", "-c", `
    git() {
      echo "git $*" >&2
      case "$*" in
        ls-remote*main) echo "$MAIN" ;;
        ls-remote*) echo "$HEAD_SHA" ;;
        rev-parse*) echo proposal ;;
        *" push "*) PR=$REOPENED; test "$LEASE" = ok ;;
      esac
    }
    cp() { echo "cp $*" >&2; }
    cut() { read -r sha && echo "$sha"; }
    gh() {
      echo "gh $*" >&2
      if [[ "$1" = pr ]]; then echo "url/3"
      elif [[ -n "$created" ]]; then printf '%s\\n' "$AFTER"
      else echo "$PR"
      fi
    }
    ${writer}
  `], { encoding: "utf8", env: {
    PATH: "/dev/null", GITHUB_SHA: "base", MAIN: "base", GITHUB_REPOSITORY: "owner/project",
    GITHUB_RUN_ID: "123", GITHUB_RUN_ATTEMPT: "1", HEAD_SHA: "proposal", LEASE: "ok", RUNNER_TEMP: dir,
    AFTER: "url/3\tharvest/queue-123-1\tproposal\tmain\tbase", ...env,
  } });
  try {
    if (result.status === 0 && result.stderr.includes("gh pr create")) {
      assert.match(readFileSync(join(dir, "proposal/harvest.md"), "utf8"), /proposal.*base/);
    }
    return result;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test("no cache, no checkpoint and no proposal for an empty data delta", () => {
  assert.match(harvest, /npm run harvest -- --weekly/);
  assert.match(harvest, /git diff --name-only HEAD .*data\/review-retirements.json/);
  assert.match(harvest, /proposal\/data\/review-retirements.json/);
  assert.match(writer, /git add .*review-retirements/);
  assert.doesNotMatch(harvest, /checkpoint|actions\/cache|restore\.mts|harvest\.json/i);
  assert.match(harvest, /if: needs.scan.outputs.proposal != ''/);
  const gate = harvest.split("run: |\n")[1].split("\n      - name:")[0];
  const result = spawnSync("/bin/bash", ["-ec", 'git() { :; }\n' + gate],
    { encoding: "utf8", env: { PATH: "/dev/null", GITHUB_OUTPUT: "/dev/stdout" } });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout, "");
});

test("open and reopened proposals remain untouched, including already merged content", () => {
  const open = write({ PR: "2" });
  assert.equal(open.status, 0, open.stderr);
  assert.doesNotMatch(open.stderr, / push |gh pr create|PATCH/);
  const reopened = write({ REOPENED: "2" });
  assert.equal(reopened.status, 0, reopened.stderr);
  assert.doesNotMatch(reopened.stderr, /gh pr create|PATCH/);
  for (const env of [{ MAIN: "other" }, { LEASE: "rejected" }, { HEAD_SHA: "moved" }]) {
    const result = write(env);
    assert.notEqual(result.status, 0);
    assert.doesNotMatch(result.stderr, /gh pr create|PATCH/);
  }
});

test("the writer leases a new branch and opens a PR only for its checked head", () => {
  const create = write({});
  assert.equal(create.status, 0, create.stderr);
  assert.match(create.stderr, /--force-with-lease=refs\/heads\/harvest\/queue-123-1: origin/);
  assert.match(create.stderr, /gh pr create --base main --head harvest\/queue-123-1 .*--body-file .*runner temp-.*\/proposal\/harvest.md/);
});

test("a concurrent reopen or changed PR head or base requires reconciliation after creation", () => {
  const checked = "url/3\tharvest/queue-123-1\tproposal\tmain\tbase";
  for (const AFTER of ["", checked + "\nurl/2", checked.replace("proposal", "moved"),
    checked.replace("main", "other"), checked.replace("base", "advanced"), checked.replace("url/3", "url/4")]) {
    const result = write({ AFTER });
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /gh pr create/);
    assert.match(result.stdout, /Reconcile/);
    assert.doesNotMatch(result.stderr, /PATCH|pr close/);
  }
});
