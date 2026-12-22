import { join } from "node:path";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { z } from "zod/v4";
import type { Answer, Lemma } from "../tools/card.ts";
import { createPlanner, maxIdentifier, searchError } from "../tools/input.mts";
import { readJson, root, upstream as pin } from "../tools/paths.mts";
import { applicationSummary, createSearch, proofSteps, readIndex, withStatus } from "../tools/query.mts";

const { name, version } = readJson<{ name: string; version: string }>(join(root, "package.json"));
const registrySetup = import.meta.url.endsWith(".mjs")
  ? `With Git supporting --revision, run in the consumer directory:\n` +
    `npm install rattle-lemmas@${version}\n` +
    `git clone --depth 1 --revision ${pin} --no-tags https://github.com/anthropics/rattle.git rattle\n` +
    'RATTLE_UPSTREAM="$PWD/rattle" node_modules/.bin/rattle-lemmas setup\n' +
    "Resolve registry project mounts from node_modules/rattle-lemmas. Mount rattle_lemmas there."
  : "Run npm ci and RATTLE_UPSTREAM=/path/to/pinned/rattle npx tsx tools/setup.mts in the rattle-lemmas checkout. " +
    "Resolve registry project mounts from that root. Mount rattle_lemmas there.";

const cards = readIndex();
const query = createSearch(cards);
const plan = createPlanner(cards);
const byId = new Map(cards.map(card => [card.id, card]));
const copies = new Map(cards.flatMap(card => card.home === "registry" && card.copiedFrom &&
  withStatus(card).status === "accepted" ? [[card.copiedFrom, card] as const] : []));
const registryProject = readJson<{ mounts: Record<string, string>; "native-extensions": string[] }>(
  join(root, "antt-project.json"));
const projects = readJson<Record<string, object>>(join(root, "index/projects.json"));

function registryGuide(card: Extract<Lemma, { home: "registry" }>) {
  const { id, home, upstream, status, mount } = withStatus(card);
  return {
    id, home, upstream, status, mount, import: card.import,
    project: {
      mounts: { ...mount, ...registryProject.mounts },
      "native-extensions": registryProject["native-extensions"],
    },
    setup: registrySetup + " For generated projects set RATTLE_CORE to the same core " +
      "specs project during setup and mount rattle_lemmas at the resulting .cache/generated directory. " +
      "Keep generated mounts including RattleGenerated. Enable nat, char and string.",
  };
}

function proofGuide(card: Answer) {
  const generated = Object.keys(card.mount).some(key => key.startsWith("Rattle"));
  const setup = [
    card.home === "registry" && registrySetup,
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
  if (card.home === "upstream-hidden") {
    const copy = copies.get("match" in card ? card.match : card.id);
    if (copy && copy.fingerprint === card.fingerprint) card = copy;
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
  if (home === "link-only") {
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
