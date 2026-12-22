import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { root } from "./paths.mts";

const cwd = mkdtempSync(join(tmpdir(), "rattle-lemmas-pack-"));
const bin = join(cwd, "node_modules/.bin/rattle-lemmas");
const installed = join(cwd, "node_modules/rattle-lemmas");
const client = new Client({ name: "pack-test", version: "1" });

function find(...args: string[]) {
  const output = execFileSync(bin, ["find", ...args], { cwd, encoding: "utf8" });
  return JSON.parse(output)[0].id;
}

try {
  console.log("Testing tarball in", cwd);
  mkdirSync(join(root, "dist"), { recursive: true });
  writeFileSync(join(root, "dist/stale.mjs"), "");
  execFileSync("npm", ["pack", "--pack-destination", cwd, "--loglevel=error"], { cwd: root, stdio: "inherit" });
  const [tarball] = readdirSync(cwd);
  writeFileSync(join(cwd, "package.json"), "{}\n");
  execFileSync("npm", ["install", "--omit=dev", "--no-audit", "--no-fund", "--prefer-offline", join(cwd, tarball)],
    { cwd, stdio: "inherit" });

  assert.ok(!existsSync(join(installed, "dist/stale.mjs")), "stale build output in package");
  for (const path of ["src", "skill", "docs/Apache-2.0.txt", "docs/MIT-notices.txt", "LICENSE", "NOTICE", "README.md"]) {
    const files = path === "src" || path === "skill" ? readdirSync(join(root, path)).map(f => join(path, f)) : [path];
    for (const file of files) assert.deepEqual(readFileSync(join(installed, file)), readFileSync(join(root, file)));
  }
  assert.match(execFileSync(bin, ["--help"], { cwd, encoding: "utf8" }), /^Usage:/);
  const unknown = spawnSync(bin, ["unknown"], { cwd, encoding: "utf8" });
  assert.equal(unknown.status, 1);
  assert.match(unknown.stderr, /^Usage:/);
  assert.doesNotMatch(unknown.stderr, /\bat |ERR_|node:|file:\/\//);
  assert.equal(find("length", "take"), "native.List.take-length");
  assert.equal(find("--names", "length,take"), "native.List.take-length");
  assert.equal(find("--statement", "(a b : Bool) -> a && b = true -> b = true"), "tactic.and-right");
  assert.equal(find("--name", "length-take"), "native.List.length-take");

  await client.connect(new StdioClientTransport({ command: bin, args: ["mcp"], cwd }));
  const { tools } = await client.listTools();
  assert.deepEqual(tools.map(tool => tool.name).sort(), ["find_lemma", "how_to_import", "lemma"]);
  if (process.env.PACK_TEST_OUTPUT) copyFileSync(join(cwd, tarball), process.env.PACK_TEST_OUTPUT);
  console.log("Installed CLI and MCP tools passed");
} finally {
  await client.close();
  rmSync(cwd, { recursive: true, force: true });
}
