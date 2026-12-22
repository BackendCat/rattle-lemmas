import { join } from "node:path";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { z } from "zod/v4";
import { createImportGuide } from "../tools/guide.mts";
import { createPlanner, maxIdentifier, searchError } from "../tools/input.mts";
import { readJson, root } from "../tools/paths.mts";
import { createSearch, readIndex, withStatus } from "../tools/query.mts";

const { name, version } = readJson<{ name: string; version: string }>(join(root, "package.json"));
const cards = readIndex();
const query = createSearch(cards);
const plan = createPlanner(cards);
const byId = new Map(cards.map(card => [card.id, card]));
const importGuide = createImportGuide(cards);

function answer(value: Record<string, unknown>): CallToolResult {
  return { content: [{ type: "text", text: JSON.stringify(value) }], structuredContent: value };
}

function error(text: string): CallToolResult {
  return { content: [{ type: "text", text }], isError: true };
}

const server = new McpServer({ name, version });
const text = z.string();
const byCard = { id: text.describe("Exact id returned by find_lemma") };

server.registerTool("find_lemma", {
  description: "Before stating and proving a Rattle helper lemma, search for an existing proof. " +
    "Give the AnTT statement, names it mentions, or a lemma name or id. Compare up to five candidates including checked tactic lines.",
  inputSchema: {
    statement: text.optional(),
    names: z.array(text.catch("")).optional(),
    name: text.optional(),
  },
}, input => {
  const planned = plan(input);
  const reason = searchError(planned);
  if (reason) return error(reason);
  return answer(query(planned));
});

server.registerTool("lemma", {
  description: "When a search hit looks useful, check its full statement, definitions and sources against your goal.",
  inputSchema: byCard,
}, ({ id }) => {
  const card = id.length <= maxIdentifier && byId.get(id.trim());
  return card ? answer(withStatus(card)) : error("Unknown lemma id.");
});

server.registerTool("how_to_import", {
  description: "Once a lemma fits, get the exact import, mount and project setup before editing the proof. " +
    "For unavailable lemmas, find out why they cannot be imported.",
  inputSchema: byCard,
}, ({ id }) => {
  const card = id.length <= maxIdentifier && byId.get(id.trim());
  return card ? answer(importGuide(card)) : error("Unknown lemma id.");
});

await server.connect(new StdioServerTransport());
