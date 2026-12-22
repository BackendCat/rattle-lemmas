import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import test from "node:test";
import { root } from "./paths.mts";

function cli(...args: string[]) {
  return spawnSync(process.execPath, ["--import", "tsx", "tools/cli.mts", ...args], { cwd: root, encoding: "utf8" });
}

test("show accepts a pasted id and -- ends option processing", () => {
  const id = "native.List.drop-drop";
  const show = cli("show", "--json", " " + id + " ");
  assert.equal(show.status, 0, show.stderr);
  assert.equal(JSON.parse(show.stdout).id, id);
  for (const word of ["--help", "-h"]) {
    const miss = cli("find", "--json", "--", word);
    assert.equal(miss.status, word === "--help" ? 1 : 0);
    assert.equal(JSON.parse(miss.stdout).readAs, "name");
  }
});

test("a definition miss can still be a lemma name", () => {
  for (const name of ["native.List.drop-drop", "drop_none"]) {
    const miss = cli("find", "--as", "uses", name);
    assert.equal(miss.status, 1);
    assert.match(miss.stdout, /Read as definitions/);
    assert.match(miss.stdout, /find --as name/);
    assert.doesNotMatch(miss.stdout, /No lemma/);
  }
});
