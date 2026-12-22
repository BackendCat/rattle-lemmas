import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test, { type TestContext } from "node:test";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { CallToolResultSchema } from "@modelcontextprotocol/sdk/types.js";
import { linkPromotions } from "../tools/registry.mts";
import { readAllCards } from "../tools/query.mts";
import { root } from "../tools/paths.mts";

function fixture(t: TestContext) {
  const cwd = mkdtempSync(join(tmpdir(), "registry-guide-"));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  for (const path of ["mcp", "tools", "package.json", "UPSTREAM", "antt-project.json"]) {
    cpSync(join(root, path), join(cwd, path), { recursive: true });
  }
  symlinkSync(join(root, "node_modules"), join(cwd, "node_modules"), "dir");
  mkdirSync(join(cwd, "data"));
  writeFileSync(join(cwd, "data/review-retirements.json"), "[]");
  return cwd;
}

test("the stdio server finds, identifies and explains how to import a lemma", async t => {
  const cwd = fixture(t);
  symlinkSync(join(root, "index"), join(cwd, "index"), "dir");
  const client = new Client({ name: "rattle-lemmas-test", version: "1.0.0" });
  t.after(() => client.close());
  await client.connect(new StdioClientTransport({
    command: join(root, "node_modules/.bin/tsx"),
    args: [join(cwd, "mcp/server.mts")],
    cwd: tmpdir(),
  }));

  const { tools } = await client.listTools();
  assert.deepEqual(tools.map(tool => tool.name).sort(), ["find_lemma", "how_to_import", "lemma"]);

  async function call(name: string, args: Record<string, unknown>) {
    const result = CallToolResultSchema.parse(await client.callTool({ name, arguments: args }));
    const [block] = result.content;
    assert.ok(block.type === "text");
    assert.ok(!result.isError, block.text);
    assert.deepEqual(result.structuredContent, JSON.parse(block.text));
    return result.structuredContent!;
  }

  const cli = execFileSync(process.execPath, ["--import", "tsx", "tools/find.mts", "--name", "length-take"],
    { cwd, encoding: "utf8" });
  const hits = await call("find_lemma", { name: "length-take" });
  assert.deepEqual(hits.cards, JSON.parse(cli));
  assert.ok(Array.isArray(hits.cards));
  const [first] = hits.cards;
  assert.equal(first.import, "from native.List use length-take");
  const card = await call("lemma", { id: first.id });
  assert.equal(card.statement, first.statement);
  assert.equal(card.status, "accepted");
  assert.ok(Array.isArray(card.sources));
  assert.ok(Array.isArray(card.names));

  const exact = await call("find_lemma", { statement: card.statement, names: card.names });
  assert.ok(Array.isArray(exact.cards));
  assert.equal(exact.cards[0].id, first.id);
  const guide = await call("how_to_import", { id: first.id });
  assert.equal(guide.import, first.import);
  assert.deepEqual(guide.mount, { native: "rattle/antt/lib/native" });
  assert.deepEqual(guide.project, {
    mounts: { native: "rattle/antt/lib/native", std: "rattle/antt/lib" },
    "native-extensions": ["nat"],
  });

  for (const id of ["family.1", "std.Path.\u2219-\u2219\u207b\u00b9", "slice.drop_take_swap"]) {
    for (const args of [{ name: id }, { names: [id] }]) {
      const found = await call("find_lemma", args);
      assert.ok(Array.isArray(found.cards));
      assert.equal(found.cards[0].id, id);
    }
  }
  const visible = readAllCards();
  {
    const statement = "(p q : Bool) \u2192 p || q \u2261 true \u2192 (p \u2261 true) \u228e (q \u2261 true)";
    const tacticCli = execFileSync(process.execPath, ["--import", "tsx", "tools/find.mts", "--statement", statement],
      { cwd, encoding: "utf8" });
    const results = await call("find_lemma", { statement });
    assert.deepEqual(await call("find_lemma", { names: statement.split(" ") }), results);
    assert.deepEqual(await call("find_lemma", { names: [statement] }), results);
    assert.deepEqual(results.cards, JSON.parse(tacticCli));
    assert.ok(Array.isArray(results.cards));
    const [tactic] = results.cards;
    assert.equal(tactic.home, "tactic");
    assert.equal(tactic.proof, "grind");
    assert.equal(tactic.status, "accepted");
    assert.deepEqual(tactic.parameters, ["p", "q", "hyp2"]);
    assert.deepEqual(tactic.imports, [
      "from std.Bool use Bool, true, \u25cc||\u25cc", "from std.Path use \u25cc\u2261\u25cc",
      "from std.Logic use \u25cc\u228e\u25cc",
    ]);
    for (const tool of ["lemma", "how_to_import"]) {
      const result = await call(tool, { id: tactic.id });
      assert.equal(result.proof, tactic.proof);
      assert.deepEqual(result.imports, tactic.imports);
      assert.ok(!("import" in result));
    }
  }

  {
    const app = await call("find_lemma", { name: "replicate_next" });
    assert.ok(Array.isArray(app.cards));
    const step = await call("how_to_import", { id: app.cards[0].id });
    assert.equal(app.cards[0].application.unfold, "replicate");
    assert.equal(app.cards[0].application.status, "accepted");
    assert.equal(app.cards[0].id, app.cards[0].application.target);
    assert.ok(Array.isArray(step.applications));
    const match = step.applications.find(goal => goal.name === "replicate_next");
    assert.equal(step.import, "from native.List use replicate-append-replicate");
    assert.equal(match.proof, "grind (replicate-append-replicate)");
    assert.match(String(match.setup), /unfolding replicate/);
  }

  const registry = await call("how_to_import", { id: "elem.is_found" });
  assert.equal(registry.import, "from rattle_lemmas.Elem use is_found");
  assert.equal(registry.status, "accepted");
  assert.deepEqual(registry.mount, { rattle_lemmas: "../rattle-lemmas" });
  assert.match(String(registry.setup), /RATTLE_UPSTREAM/);
  assert.deepEqual(await call("how_to_import", { id: "family.1" }), registry);

  const copies = visible.filter(c => c.home === "registry" && c.copiedFrom);
  assert.equal(copies.length, 29);
  for (const copy of copies) {
    assert.ok(copy.home === "registry");
    const viaOriginal = await call("how_to_import", { id: copy.copiedFrom });
    assert.deepEqual(viaOriginal, await call("how_to_import", { id: copy.id }));
    assert.equal(viaOriginal.status, "accepted");
  }
  assert.deepEqual(registry.project, {
    mounts: {
      rattle_lemmas: "../rattle-lemmas",
      std: "../rattle-lemmas/.cache/upstream/antt/lib",
      native: "../rattle-lemmas/.cache/upstream/antt/lib/native",
    },
    "native-extensions": ["nat"],
  });

  const spec = await call("how_to_import", { id: "Rattle.core.specs.Derive.folded" });
  assert.match(String(spec.setup), /generated Rattle project/);
  for (const [id, home] of [
    [visible.find(c => c.home === "link-only" && !c.registry)!.id, "link-only"],
    ["reals.Analysis.Atan.arcsine", "upstream-hidden"],
  ]) {
    const unavailable = await call("how_to_import", { id });
    assert.equal(unavailable.home, home);
    assert.ok(unavailable.reason);
    assert.ok(!("import" in unavailable || "mount" in unavailable));
  }

  for (const name of ["lemma", "how_to_import"]) {
    assert.equal((await client.callTool({ name, arguments: { id: "missing" } })).isError, true);
  }
  for (const args of [{}, { names: [] }, { statement: " " }]) {
    assert.equal((await client.callTool({ name: "find_lemma", arguments: args })).isError, true);
  }
  for (const [name, args] of [
    ["find_lemma", { names: Array(129).fill("length") }],
    ["find_lemma", { names: Array(512).fill(null) }],
    ["find_lemma", { names: ["x".repeat(257)] }],
    ["find_lemma", { name: "x".repeat(257) }],
    ["find_lemma", { statement: "x".repeat(4097) }],
    ["find_lemma", { statement: "(".repeat(65) + "x" + ")".repeat(65) }],
    ["lemma", { id: "x".repeat(4096) }],
    ["how_to_import", { id: "x".repeat(4096) }],
  ] as const) {
    const rejected = CallToolResultSchema.parse(await client.callTool({ name, arguments: args }));
    assert.equal(rejected.isError, true);
    assert.ok(JSON.stringify(rejected.content).length < 220);
  }
  const empty = await call("find_lemma", { names: ["unmentioned_name"] });
  assert.deepEqual(empty.cards, []);
  assert.match(String(empty.message), /No confident match/);
  const nonsense = "(f : Foo) -> frobnicate f = quux";
  const weak = await call("find_lemma", { statement: nonsense });
  assert.deepEqual(weak.cards, []);
  assert.ok(Array.isArray(weak.closest) && weak.closest[0].match === "weak");
  assert.deepEqual(weak, JSON.parse(execFileSync(process.execPath,
    ["--import", "tsx", "tools/find.mts", "--statement", nonsense], { cwd, encoding: "utf8" })));
});

test("promotion redirects the original unresolved id and retains its sources", async t => {
  const cards = readAllCards();
  const original = cards.find(c => c.id === "family.14");
  assert.ok(original && "witness" in original);
  delete original.registry;
  const sources = structuredClone(original.sources);
  const template = cards.find(c => c.id === "elem.is_found");
  assert.ok(template && template.home === "registry");
  const promoted = { ...template, id: "prelude.cond-false", name: "cond-false", module: "rattle_lemmas.Prelude",
    family: "harvest." + original.fingerprint, fingerprint: original.fingerprint, names: original.names,
    statement: original.statement!, import: "from rattle_lemmas.Prelude use cond-false" };
  assert.throws(() => linkPromotions([original], [{ ...promoted, names: ["different"] }]), /definitions/);
  linkPromotions([original], [template]);
  assert.equal(original.registry, undefined);
  linkPromotions([original], [promoted]);
  const cwd = fixture(t);
  mkdirSync(join(cwd, "index"));
  writeFileSync(join(cwd, "index/areas.json"), '["Prelude"]');
  writeFileSync(join(cwd, "index/projects.json"), "{}");
  writeFileSync(join(cwd, "index/Prelude.json"), JSON.stringify([original, promoted]));
  const client = new Client({ name: "promotion-test", version: "1" });
  t.after(() => client.close());
  await client.connect(new StdioClientTransport({ command: process.execPath,
    args: ["--import", "tsx", "mcp/server.mts"], cwd }));
  async function call(name: string, args: object) {
    return CallToolResultSchema.parse(await client.callTool({ name, arguments: { ...args } })).structuredContent!;
  }
  const guide = await call("how_to_import", { id: original.id });
  assert.equal(guide.import, promoted.import);
  assert.equal(guide.home, "registry");
  assert.deepEqual((await call("lemma", { id: original.id })).sources, sources);
  const hits = await call("find_lemma", { statement: original.statement, names: original.names });
  assert.ok(Array.isArray(hits.cards));
  assert.deepEqual(hits.cards.map(c => c.id), [promoted.id]);
});
