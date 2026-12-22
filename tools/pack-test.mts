import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { CallToolResultSchema } from "@modelcontextprotocol/sdk/types.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { readAllCards } from "./query.mts";
import { readRetirements } from "./review.mts";
import { checkReleasePins } from "./release-pins.mts";
import { checkout, readJson, root, upstream } from "./paths.mts";

const cwd = mkdtempSync(join(tmpdir(), "rattle-lemmas-pack-"));
const bin = join(cwd, "node_modules/.bin/rattle-lemmas");
const installed = join(cwd, "node_modules/rattle-lemmas");
const antt = join(checkout, "antt/target/release/antt");
const std = join(checkout, "antt/lib");
const toolchain = { std, native: join(std, "native") };
const client = new Client({ name: "pack-test", version: "1" });

function find(...args: string[]) {
  const output = execFileSync(bin, ["find", ...args], { cwd, encoding: "utf8" });
  return JSON.parse(output)[0].id;
}

async function howToImport(id: string) {
  const response = await client.callTool({ name: "how_to_import", arguments: { id } });
  const guide = CallToolResultSchema.parse(response).structuredContent;
  assert.ok(guide);
  return guide;
}

function checkConsumer(guide: Record<string, unknown>, source: string) {
  assert.ok(guide.project && typeof guide.project === "object");
  assert.equal((guide.steps as { check: string }).check, "antt check src");
  const project = { name: "consumer", ...guide.project };
  writeFileSync(join(cwd, "antt-project.json"), JSON.stringify(project));
  writeFileSync(join(cwd, "src/Lib.antt"), source + "\n");
  execFileSync(antt, ["check", "src"], { cwd, stdio: "inherit",
    env: { ...process.env, ANTT_CACHE_DIR: mkdtempSync(join(cwd, "consumer-cache-")) } });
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
    const files = path === "src" || path === "skill" ? readdirSync(join(root, path), { recursive: true, withFileTypes: true })
      .filter(entry => entry.isFile()).map(entry => relative(root, join(entry.parentPath, entry.name))) : [path];
    for (const file of files) assert.deepEqual(readFileSync(join(installed, file)), readFileSync(join(root, file)));
  }
  // Mirror the public index. Only the root std and native mounts are rewritten.
  const standalone = join(cwd, "standalone");
  cpSync(join(installed, "src"), join(standalone, "src"), { recursive: true });
  const config = readJson<{ mounts: Record<string, string> }>(join(installed, "antt-project.json"));
  Object.assign(config.mounts, toolchain);
  writeFileSync(join(standalone, "antt-project.json"), JSON.stringify(config));
  execFileSync(antt, ["check", "src"], { cwd: standalone, stdio: "inherit",
    env: { ...process.env, ANTT_CACHE_DIR: join(cwd, "antt-cache") } });

  assert.match(execFileSync(bin, ["--help"], { cwd, encoding: "utf8" }), /^Usage:/);
  const unknown = spawnSync(bin, ["unknown"], { cwd, encoding: "utf8" });
  assert.equal(unknown.status, 1);
  assert.match(unknown.stderr, /^Usage:/);
  assert.doesNotMatch(unknown.stderr, /\bat |ERR_|node:|file:\/\//);
  for (const RATTLE_UPSTREAM of [undefined, join(cwd, "missing"), cwd]) {
    const setup = spawnSync(bin, ["setup"], { cwd, encoding: "utf8", env: { ...process.env, RATTLE_UPSTREAM } });
    assert.equal(setup.status, 1);
    assert.equal(setup.stderr, `Set RATTLE_UPSTREAM to a checkout of anthropics/rattle at ${upstream}\n`);
  }
  const empty = join(cwd, "empty");
  mkdirSync(empty);
  const bare = execFileSync(bin, ["find", "drop_take_swap"], { cwd: empty, encoding: "utf8" });
  assert.equal(JSON.parse(bare)[0].id, "slice.drop_take_swap");
  assert.equal(find("length", "take"), "native.List.take-length");
  assert.equal(find("--names", "length,take"), "native.List.take-length");
  const tactic = readAllCards().find(c => c.id === "tactic.and-right")!;
  if (readRetirements().some(row => row.fingerprint === tactic.fingerprint)) {
    const hits = execFileSync(bin, ["find", "--name", tactic.id], { cwd, encoding: "utf8" });
    assert.ok(!hits.includes(tactic.id));
  } else {
    assert.equal(find("--statement", "(a b : Bool) -> a && b = true -> b = true"), tactic.id);
  }
  assert.equal(find("--name", "length-take"), "native.List.length-take");

  await client.connect(new StdioClientTransport({ command: bin, args: ["mcp"], cwd }));
  const { tools } = await client.listTools();
  assert.deepEqual(tools.map(tool => tool.name).sort(), ["find_lemma", "how_to_import", "lemma"]);
  const guide = await howToImport("slice.drop_take_swap");
  assert.equal(guide.import, "from rattle_lemmas.Slice use drop_take_swap");
  const steps = guide.steps as Record<string, string>;
  assert.equal(steps.install, "npm install rattle-lemmas@" + readJson<{ version: string }>(join(installed, "package.json")).version);
  assert.ok(steps.locate.includes(upstream));
  symlinkSync(checkout, join(cwd, "rattle"), "dir");
  assert.equal(steps.setup, 'RATTLE_UPSTREAM="$PWD/rattle" node_modules/.bin/rattle-lemmas setup');
  execFileSync("sh", ["-c", steps.setup], { cwd, env: { ...process.env, RATTLE_CORE: undefined } });
  const { mounts } = guide.project as { mounts: Record<string, string> };
  assert.equal(mounts.rattle_lemmas, "node_modules/rattle-lemmas");
  for (const mount of Object.values(mounts)) assert.ok(existsSync(join(cwd, mount)), mount);
  mkdirSync(join(cwd, "src"));
  checkConsumer(guide, guide.import);

  // Assemble a registry example and one upstream use with an unfolding directive.
  for (const [id, example] of [["elem.at_dropped", "drop_get"], ["native.List.replicate-append-replicate", "replicate_snoc"]]) {
    const { applications } = await howToImport(id);
    assert.ok(Array.isArray(applications));
    const goal = applications.find(a => a.name === example);
    assert.ok(goal, example);
    const { name, statement, parameters, imports, unfold, proof } = goal;
    checkConsumer(goal, [...imports, "", name + " : " + statement,
      ...(unfold ? ["unfolding " + unfold] : []), [name, ...parameters, "=", proof].join(" ")].join("\n"));
  }

  const elem = await howToImport("elem.is_found");
  assert.equal(elem.import, "from rattle_lemmas.Elem use is_found");
  const project = { name: "consumer", mounts, "native-extensions": ["nat"] };
  checkConsumer(elem, elem.import + "\nfrom rattle_lemmas.Bits use bit-test");

  const core = join(cwd, "core");
  cpSync(join(installed, "src/Vendor/Rattle/core/specs"), join(core, "src"), { recursive: true });
  writeFileSync(join(core, "antt-project.json"), JSON.stringify({ name: "Core", mounts: toolchain }));
  execFileSync(bin, ["setup"], { cwd, env: { ...process.env, RATTLE_UPSTREAM: checkout, RATTLE_CORE: core } });
  project.mounts.rattle_lemmas += "/.cache/generated";
  project["native-extensions"].push("char", "string");
  writeFileSync(join(cwd, "antt-project.json"), JSON.stringify(project));
  execFileSync(antt, ["check", "--no-cache", "src"], { cwd, stdio: "inherit" });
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
