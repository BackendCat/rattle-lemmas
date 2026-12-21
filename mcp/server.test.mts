import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import test from "node:test";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { CallToolResultSchema } from "@modelcontextprotocol/sdk/types.js";
import { root } from "../tools/paths.mts";

test("the stdio server finds, identifies and explains how to import a lemma", async t => {
  const client = new Client({ name: "rattle-lemmas-test", version: "1.0.0" });
  t.after(() => client.close());
  await client.connect(new StdioClientTransport({
    command: process.execPath,
    args: ["--import", "tsx", "mcp/server.mts"],
    cwd: root,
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
    { cwd: root, encoding: "utf8" });
  const hits = await call("find_lemma", { name: "length-take" });
  assert.deepEqual(hits.cards, JSON.parse(cli));
  assert.ok(Array.isArray(hits.cards));
  const [first] = hits.cards;
  assert.equal(first.import, "from native.List use length-take");
  const card = await call("lemma", { id: first.id });
  assert.equal(card.statement, first.statement);
  assert.equal(card.status, "unchecked");
  assert.ok(Array.isArray(card.sources));
  assert.ok(Array.isArray(card.names));

  const exact = await call("find_lemma", { statement: card.statement, names: card.names });
  assert.ok(Array.isArray(exact.cards));
  assert.equal(exact.cards[0].id, first.id);
  const guide = await call("how_to_import", { id: first.id });
  assert.equal(guide.import, first.import);
  assert.deepEqual(guide.mount, { native: "antt/lib/native" });
  assert.deepEqual(guide.project, {
    mounts: { native: "antt/lib/native", std: "antt/lib" },
    "native-extensions": ["nat"],
  });

  const registry = await call("how_to_import", { id: "elem.is_found" });
  assert.equal(registry.import, "from rattle_lemmas.Elem use is_found");
  assert.equal(registry.status, "accepted");
  assert.deepEqual(registry.mount, { rattle_lemmas: "." });
  assert.match(String(registry.setup), /RATTLE_UPSTREAM/);
  assert.deepEqual(await call("how_to_import", { id: "family.1" }), registry);

  const spec = await call("how_to_import", { id: "Rattle.core.specs.Derive.folded@314" });
  assert.match(String(spec.setup), /generated Rattle project/);
  for (const [id, home] of [
    ["family.48", "none"],
    ["Rattle.core.crate.proofs.Numbers.Elementary.Proofs.Lanes.Lists.is_found@56", "upstream-hidden"],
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
  assert.deepEqual(await call("find_lemma", { names: ["unmentioned_name"] }), { cards: [] });
});
