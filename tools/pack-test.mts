import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { CallToolResultSchema } from "@modelcontextprotocol/sdk/types.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { readIndex } from "./query.mts";
import { checkReleasePins } from "./release-pins.mts";
import { checkout, root } from "./paths.mts";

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
  execFileSync("npm", ["install", "--package-lock=true", "--omit=dev", "--no-audit", "--no-fund", "--prefer-offline", join(cwd, tarball)],
    { cwd, stdio: "inherit" });

  checkReleasePins(installed);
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
  const tactic = readIndex().find(c => c.id === "tactic.and-right");
  if (tactic) assert.equal(find("--statement", "(a b : Bool) -> a && b = true -> b = true"), tactic.id);
  assert.equal(find("--name", "length-take"), "native.List.length-take");

  await client.connect(new StdioClientTransport({ command: bin, args: ["mcp"], cwd }));
  const { tools } = await client.listTools();
  assert.deepEqual(tools.map(tool => tool.name).sort(), ["find_lemma", "how_to_import", "lemma"]);
  const guide = CallToolResultSchema.parse(await client.callTool({ name: "how_to_import", arguments: { id: "elem.is_found" } })).structuredContent;
  assert.ok(guide);
  assert.equal(guide.import, "from rattle_lemmas.Elem use is_found");
  assert.match(String(guide.setup), /RATTLE_UPSTREAM=.*node_modules\/\.bin\/rattle-lemmas setup/);
  execFileSync(bin, ["setup"], { cwd, env: { ...process.env, RATTLE_UPSTREAM: checkout, RATTLE_CORE: undefined } });
  const { mounts } = guide.project as { mounts: Record<string, string> };
  for (const mount of Object.values(mounts)) assert.ok(existsSync(join(installed, mount)), mount);
  const project = { name: "consumer", mounts: { rattle_lemmas: "node_modules/rattle-lemmas" }, "native-extensions": ["nat"] };
  writeFileSync(join(cwd, "antt-project.json"), JSON.stringify(project));
  mkdirSync(join(cwd, "src"));
  writeFileSync(join(cwd, "src/Lib.antt"), guide.import + "\n");
  execFileSync(join(checkout, "antt/target/release/antt"), ["check", "--no-cache", "src"], { cwd, stdio: "inherit" });
  const archive = readFileSync(join(cwd, tarball));
  const lock = JSON.parse(readFileSync(join(cwd, "package-lock.json"), "utf8"));
  assert.equal(lock.packages["node_modules/rattle-lemmas"].integrity,
    "sha512-" + createHash("sha512").update(archive).digest("base64"), "archive differs from npm install");
  if (process.env.PACK_TEST_OUTPUT) writeFileSync(process.env.PACK_TEST_OUTPUT, archive);
  console.log("Installed CLI and MCP tools passed");
} finally {
  await client.close();
  rmSync(cwd, { recursive: true, force: true });
}
