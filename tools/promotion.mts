import { posix } from "node:path";
import { parseFile, proofBlock, type Queued } from "./candidates.mts";
import { ownerCount, signature, tokens } from "./card.ts";
import { github, validateRepo } from "./github.mts";
import { definitions, harvest } from "./harvest.mts";
import { areaOf, type Snapshot } from "./index-ecosystem.mts";
import { classify, fileLicence, licenceFile, permissive } from "./licence.mts";
import { upstream } from "./paths.mts";

export function select(queue: Queued[], key: string) {
  const rows = queue.filter(row => key && row.fingerprint.startsWith(key));
  if (rows.length !== 1) throw new Error("Expected one family fingerprint or unique prefix");
  const row = rows[0];
  if (row.status !== "new" || !row.statement || !permissive.has(row.source.licence ?? "")) {
    throw new Error("Expected a new family with a permissive source");
  }
  return row;
}

export async function readWitness({ source: { repo, commit, path } }: Queued) {
  const base = "repos/" + validateRepo(repo);
  if (!/^[a-f0-9]{40}(?:[a-f0-9]{24})?$/.test(commit) || /[\r\n\0]/.test(path) || !path.endsWith(".antt")) {
    throw new Error("Invalid witness location");
  }
  const response = await github(base + "/git/trees/" + commit + "?recursive=1");
  const result: { truncated: boolean; tree: { path: string; mode: string; sha: string }[] } = await response.json();
  if (result.truncated) throw new Error("Incomplete source tree");
  async function blob(file: string) {
    const entry = result.tree.find(e => e.path === file);
    if (!entry?.mode.startsWith("100") || !/^[a-f0-9]{40}(?:[a-f0-9]{24})?$/.test(entry.sha)) throw new Error("Missing blob");
    const source = await github(base + "/git/blobs/" + entry.sha, "application/vnd.github.raw+json");
    return Buffer.from(await source.arrayBuffer());
  }
  let folder = posix.dirname(path);
  let fallback = null;
  while (true) {
    const licences = result.tree.filter(e => posix.dirname(e.path) === folder && licenceFile(posix.basename(e.path)));
    if (licences.length === 1) fallback = classify((await blob(licences[0].path)).toString());
    if (licences.length || folder === ".") break;
    folder = posix.dirname(folder);
  }
  return { input: await blob(path), fallback };
}

function imports(source: string, block: string, existing: string) {
  const known = definitions(existing);
  const used = new Set(tokens(block));
  const lines = [];
  const pattern = /^(?:pub )?from ((?:std|native|Prim|Rattle\.core)\.[\w.]+) use[ \t]+([^\n]*(?:\n[ \t]+[^\n]*)*)/gm;
  for (const [, module, list] of source.matchAll(pattern)) {
    const items = [];
    for (const item of list.split(",")) {
      const [name, alias = name] = item.trim().replaceAll("\u25cc", "").split(/\s+as\s+/);
      if (!used.has(alias) || known.has(alias)) continue;
      items.push(item.trim());
      known.set(alias, module + "." + name);
    }
    if (items.length) lines.push("from " + module + " use " + items.join(", "));
  }
  return lines.join("\n");
}

export function prepare(row: Queued, input: Buffer, fallback: string | null) {
  const parsed = parseFile(input);
  const { repo, commit, path, line, licence } = row.source;
  if (typeof parsed === "string" || !permissive.has(licence ?? "") || fileLicence(parsed.body, fallback) !== licence) {
    throw new Error("Cannot verify source or licence");
  }
  const head = harvest(parsed.source).find(h => h.line === line);
  if (!head || head.statement !== row.statement || !/^[\p{L}\p{N}_?'!-]+$/u.test(head.name)) {
    throw new Error("Missing or changed declaration");
  }
  const fact = signature(head.statement, definitions(parsed.source, "local"));
  const sources = [row.source, ...row.witnesses];
  if (fact.fingerprint !== row.fingerprint || row.owners < 2 || ownerCount(sources) !== row.owners) {
    throw new Error("Changed fingerprint or evidence");
  }
  const snapshot: Snapshot = {
    id: "harvest." + row.fingerprint, upstream, ...fact, sources, witness: 0,
    also_proved_by: row.owners, expected: null,
  };
  const area = areaOf(fact.names);
  const block = proofBlock(parsed.source.split("\n"), head).replace(/^(?:private |pub )?/, "pub ");
  const author = "-- Author: " + repo + " " + commit + " " + path + " (line " + line + ", " + licence + ")";
  let declaration = author + "\n" + block;
  for (const context of head.context.toReversed()) {
    if (/^mod(?:ule)? _ .* where$/.test(context)) declaration = context + "\n" + declaration.replace(/^./gm, "  $&");
  }
  const append = (existing: string) => {
    const uses = imports(parsed.source, declaration, existing);
    return [existing.trimEnd(), uses, declaration].filter(Boolean).join("\n\n") + "\n";
  };
  return { area, snapshot, append, id: area.toLowerCase() + "." + head.name };
}
