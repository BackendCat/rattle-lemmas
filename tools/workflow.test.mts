import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { root } from "./paths.mts";

const harvest = readFileSync(join(root, ".github/workflows/harvest.yml"), "utf8");
const writer = harvest.split("\n  write:\n")[1].split("run: |\n").at(-1)!;

function write(env: Record<string, string>) {
  return spawnSync("/bin/bash", ["-eo", "pipefail", "-c", `
    git() {
      echo "git $*" >&2
      case "$*" in
        ls-remote*) echo "$MAIN" ;;
        *" push "*) test "$LEASE" = ok ;;
      esac
    }
    cut() { read -r sha && echo "$sha"; }
    gh() {
      echo "gh $*" >&2
      echo "$PR"
    }
    ${writer}
  `], { encoding: "utf8", env: {
    PATH: "/dev/null", GITHUB_SHA: "base", MAIN: "base", GITHUB_REPOSITORY: "owner/project",
    EXPECTED: "compared", LEASE: "ok", RUNNER_TEMP: "/runner temp", ...env,
  } });
}

test("the writer stops on a moved base or a rejected lease before editing the PR", () => {
  const moved = write({ MAIN: "other" });
  assert.notEqual(moved.status, 0);
  assert.doesNotMatch(moved.stderr, / push |^gh /m);
  const raced = write({ LEASE: "rejected" });
  assert.notEqual(raced.status, 0);
  assert.match(raced.stderr, / push --force-with-lease=refs\/heads\/harvest\/queue:compared /);
  assert.doesNotMatch(raced.stderr, /^gh /m);
});

test("the writer creates or updates the harvest PR using the checked proposal file", () => {
  const create = write({ EXPECTED: "" });
  assert.equal(create.status, 0, create.stderr);
  assert.match(create.stderr, /--force-with-lease=refs\/heads\/harvest\/queue: origin/);
  assert.match(create.stderr, /gh pr create --base main --head harvest\/queue .*--body-file \/runner temp\/proposal\/harvest.md/);
  const update = write({ PR: "23" });
  assert.equal(update.status, 0, update.stderr);
  assert.match(update.stderr, /gh api --method PATCH repos\/owner\/project\/pulls\/23 .*body=@\/runner temp\/proposal\/harvest.md/);
  assert.doesNotMatch(update.stderr, /gh pr create/);
});
