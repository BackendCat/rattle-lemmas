import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import test from "node:test";
import { root } from "./paths.mts";

function find(...args: string[]) {
  return spawnSync(process.execPath, ["--import", "tsx", "tools/find.mts", ...args],
    { cwd: root, encoding: "utf8" });
}

function invalid(...args: string[]) {
  const result = find(...args);
  assert.equal(result.status, 1);
  assert.equal(result.stdout, "");
  assert.match(result.stderr, /Usage:/);
  assert.doesNotMatch(result.stderr, /\bat |ERR_|node:|file:\/\//);
  assert.ok(result.stderr.length < 300);
}

test("bad arguments produce short usage with no stack or path", () => {
  for (const args of [[], ["--bogus"], ["--statement"], ["--name", "  "], ["--statement", "  "],
    ["--names", ", "], ["--name", "one", "--name", "two"]]) invalid(...args);
  assert.equal(find("-h").status, 0);
});

test("positional words are names", () => {
  const words = find("length", "append");
  assert.equal(words.status, 0);
  assert.deepEqual(JSON.parse(words.stdout), JSON.parse(find("--names", "length,append").stdout));
});

test("CLI bounds statement size, depth, name count and identifier length", () => {
  invalid("--statement", "x".repeat(4097));
  invalid("--statement", "(".repeat(65) + "x" + ")".repeat(65));
  invalid("--name", "x".repeat(257));
  invalid("--names", Array(129).fill("length").join(","));
});
