import { join } from "node:path";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { z } from "zod/v4";
import type { Answer, Lemma } from "../tools/card.ts";
import { readJson, root } from "../tools/paths.mts";
import { applicationSummary, createQuery, proofSteps, readIndex, summary, withStatus } from "../tools/query.mts";

const cards = readIndex();
const query = createQuery(cards);
const byId = new Map(cards.map(card => [card.id, card]));
const projects = readJson<Record<string, object>>(join(root, "index/projects.json"));

function registryGuide(card: Extract<Lemma, { home: "registry" }>) {
  const { id, home, upstream, status, mount } = withStatus(card);
  return {
    id, home, upstream, status, mount, import: card.import,
    project: {
      mounts: { ...mount, std: ".cache/upstream/antt/lib", native: ".cache/upstream/antt/lib/native",
        "Rattle.core.specs": ".cache/core" },
      "native-extensions": ["nat"],
    },
    setup: "Run npx tsx tools/setup.mts in rattle-lemmas with RATTLE_UPSTREAM set to the pinned checkout. " +
      "Resolve mounts from the rattle-lemmas root. For generated projects set RATTLE_CORE to the same core " +
      "specs project during setup. Merge mounts and enable nat.",
  };
}

function proofGuide(card: Answer) {
  const generated = Object.keys(card.mount).some(key => key.startsWith("Rattle"));
  const setup = [
    card.home === "registry" && "Run npx tsx tools/setup.mts in rattle-lemmas with RATTLE_UPSTREAM set. Mount rattle_lemmas at that root.",
    generated && "Use the generated Rattle project for Rattle specs and Prelude imports.",
    "Resolve upstream mounts from the pinned checkout. Enable nat. Copy imports and use the proof with the listed parameters.",
    card.unfold && "Put unfolding " + card.unfold + " under the signature.",
  ].filter(Boolean).join(" ");
  return {
    setup,
    ...(!generated && { project: {
      mounts: { std: "antt/lib", native: "antt/lib/native", ...card.mount },
      "native-extensions": ["nat"],
    } }),
  };
}

function importGuide(card: Lemma) {
  if ("registry" in card && card.registry) {
    const proof = byId.get(card.registry);
    if (proof?.home === "registry") card = proof;
  }
  const route = declarationGuide(card);
  if (!("applications" in card) || !card.applications) return route;
  const applications = card.applications.map(goal => ({ ...applicationSummary(goal), ...proofGuide(goal) }));
  return { ...route, applications };
}

function declarationGuide(card: Lemma) {
  const { id, home, upstream, status, mount } = withStatus(card);
  const info = { id, home, upstream, status };
  if (home === "upstream-hidden") {
    return { ...info, reason: "No public import. Look for a public equivalent or prove it locally." };
  }
  if (home === "none") {
    return { ...info, reason: "No indexed import. Prove the fact locally." };
  }
  if (card.home === "tactic") return { ...info, mount, ...proofSteps(card), ...proofGuide(card) };
  const route = { ...info, import: card.import, mount };
  if (card.home === "registry") return registryGuide(card);
  const [namespace] = Object.keys(mount);
  if (namespace.startsWith("Rattle.")) {
    return {
      ...route,
      setup: "Use the generated Rattle project for " + namespace +
        ". The source directory alone lacks generated types. Supply any module arguments in scope.",
    };
  }
  return {
    ...route,
    project: projects[namespace],
    setup: "Resolve mounts from the pinned checkout, then make them relative to your antt-project.json. " +
      "Merge mounts and native extensions. Review any declared axioms before relying on this project.",
  };
}

function answer(value: Record<string, unknown>): CallToolResult {
  return { content: [{ type: "text", text: JSON.stringify(value) }], structuredContent: value };
}

function error(text: string): CallToolResult {
  return { content: [{ type: "text", text }], isError: true };
}

const server = new McpServer({ name: "rattle-lemmas", version: "0.1.0-dev" });
const text = z.string().trim().min(1);
const byCard = { id: text.describe("Exact id returned by find_lemma") };

server.registerTool("find_lemma", {
  description: "Before stating and proving a Rattle helper lemma, search for an existing proof. " +
    "Give the AnTT statement, names it mentions, or a lemma name. Compare up to five candidates including checked tactic lines.",
  inputSchema: {
    statement: text.optional(),
    names: z.array(text).min(1).optional(),
    name: text.optional(),
  },
}, input => {
  if (!input.statement && !input.names && !input.name) return error("Supply statement, names or name.");
  return answer({ cards: query(input).map(summary) });
});

server.registerTool("lemma", {
  description: "When a search hit looks useful, check its full statement, definitions and sources against your goal.",
  inputSchema: byCard,
}, ({ id }) => {
  const card = byId.get(id);
  return card ? answer(withStatus(card)) : error("Unknown lemma id: " + id);
});

server.registerTool("how_to_import", {
  description: "Once a lemma fits, get the exact import, mount and project setup before editing the proof. " +
    "For unavailable lemmas, find out why they cannot be imported.",
  inputSchema: byCard,
}, ({ id }) => {
  const card = byId.get(id);
  return card ? answer(importGuide(card)) : error("Unknown lemma id: " + id);
});

await server.connect(new StdioServerTransport());
